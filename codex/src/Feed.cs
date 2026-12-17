using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Threading;

namespace ClipDesktop
{
    internal sealed class Recovery
    {
        public long at { get; set; }
        public double gain { get; set; }
    }

    internal sealed class Issue
    {
        public string label { get; set; }
        public string message { get; set; }
    }

    internal sealed class Alert
    {
        public string id { get; set; }
        public string kind { get; set; }
        public long at { get; set; }
    }

    internal sealed class Snapshot
    {
        public string status { get; set; }
        public string message { get; set; }
        public string reason { get; set; }
        public int total { get; set; }
        public int issueCount { get; set; }
        public long? at { get; set; }
        public double? five { get; set; }
        public double? week { get; set; }
        public double? rate { get; set; }
        public int? minutes { get; set; }
        public Recovery[] events { get; set; }
        public Issue[] issues { get; set; }
        public double[] trend { get; set; }
        public Alert[] alerts { get; set; }

        public Snapshot()
        {
            message = reason = "";
            events = new Recovery[0];
            issues = new Issue[0];
            trend = new double[0];
            alerts = new Alert[0];
        }
    }

    internal sealed class Feed : IDisposable
    {
        sealed class Reply
        {
            public int? id { get; set; }
            public Result result { get; set; }
        }

        sealed class Result
        {
            public Snapshot structuredContent { get; set; }
            public Dictionary<string, Details> _meta { get; set; }
        }

        sealed class Details
        {
            public Issue[] issues { get; set; }
            public double[] trend { get; set; }
            public Alert[] alerts { get; set; }
        }

        const int PollMs = 15000;
        readonly Action<Snapshot> update;
        readonly Dispatcher dispatcher;
        readonly JavaScriptSerializer json = new JavaScriptSerializer();
        readonly object gate = new object();
        readonly CancellationTokenSource stop = new CancellationTokenSource();
        readonly AutoResetEvent refresh = new AutoResetEvent(false);
        bool started;
        volatile bool disposed;
        int sequence;

        public Feed(Action<Snapshot> update)
        {
            if (update == null) throw new ArgumentNullException("update");
            this.update = update;
            dispatcher = Dispatcher.CurrentDispatcher;
        }

        public void Start()
        {
            lock (gate)
            {
                if (started || disposed) return;
                // Keep the worker alive just long enough to reap Node on dispatcher shutdown.
                dispatcher.ShutdownStarted += OnShutdown;
                new Thread(Run) { Name = "CLIP Monitor MCP" }.Start();
                started = true;
            }
        }

        public void Refresh()
        {
            lock (gate)
            {
                if (started && !disposed) refresh.Set();
            }
        }

        void OnShutdown(object sender, EventArgs e) { Dispose(); }

        public void Dispose()
        {
            lock (gate)
            {
                if (disposed) return;
                disposed = true;
                if (started)
                {
                    dispatcher.ShutdownStarted -= OnShutdown;
                    stop.Cancel();
                    refresh.Set();
                }
                else
                {
                    stop.Dispose();
                    refresh.Dispose();
                }
            }
        }

        void Publish(Snapshot snapshot)
        {
            if (disposed || dispatcher.HasShutdownStarted) return;
            dispatcher.BeginInvoke(new Action(delegate
            {
                if (!disposed) update(snapshot);
            }));
        }

        void Run()
        {
            try
            {
                while (!disposed)
                {
                    string error;
                    try
                    {
                        string folder = AppDomain.CurrentDomain.BaseDirectory;
                        string node = FindNode();
                        if (node == null) error = "未找到 Node.js，请安装 Node.js 22 或更高版本。";
                        else if (!File.Exists(Path.Combine(folder, "server.mjs")))
                            error = "缺少 server.mjs，请检查 CLIP Monitor 的安装目录。";
                        else
                        {
                            Serve(node, folder);
                            break;
                        }
                    }
                    catch (OperationCanceledException) { break; }
                    catch (TimeoutException) { error = "读取额度超时，正在重新连接。"; }
                    catch (InvalidDataException) { error = "额度数据格式异常，正在重新连接。"; }
                    catch (Exception) { error = "无法连接额度服务，请检查 Node.js 和本机 CLIP。"; }
                    if (disposed) break;
                    Publish(new Snapshot { status = "error", message = error, reason = error });
                    refresh.WaitOne(PollMs);
                }
            }
            finally
            {
                lock (gate)
                {
                    refresh.Dispose();
                    stop.Dispose();
                }
            }
        }

        static string FindNode()
        {
            string local = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
            string programs = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles);
            var folders = new List<string>();
            if (local.Length > 0) folders.Add(Path.Combine(local, "Programs", "nodejs"));
            if (programs.Length > 0) folders.Add(Path.Combine(programs, "nodejs"));
            folders.AddRange((Environment.GetEnvironmentVariable("PATH") ?? "").Split(';'));
            foreach (string item in folders)
            {
                string dir = item.Trim().Trim('"');
                // Only accept a fully qualified local installation, never the current directory.
                if (dir.Length < 3 || dir[1] != ':' || (dir[2] != '\\' && dir[2] != '/')) continue;
                string file = dir + @"\node.exe";
                if (File.Exists(file)) return file;
            }
            return null;
        }

        void Serve(string node, string folder)
        {
            var info = new ProcessStartInfo(node, "server.mjs")
            {
                WorkingDirectory = folder,
                CreateNoWindow = true,
                UseShellExecute = false,
                RedirectStandardInput = true,
                RedirectStandardOutput = true,
                RedirectStandardError = true,
                StandardOutputEncoding = new UTF8Encoding(false)
            };
            foreach (string name in new[] { "CLIP_MONITOR_KEY", "CLIP_MONITOR_URL", "CLIP_MONITOR_INTERVAL" })
            {
                if (!String.IsNullOrEmpty(info.EnvironmentVariables[name])) continue;
                string value = Environment.GetEnvironmentVariable(name, EnvironmentVariableTarget.User);
                if (!String.IsNullOrEmpty(value)) info.EnvironmentVariables[name] = value;
            }

            stop.Token.ThrowIfCancellationRequested();
            using (var process = Process.Start(info))
            {
                try
                {
                    // Drain diagnostics without copying any process output into the UI or a log.
                    process.BeginErrorReadLine();
                    Request(process, "initialize", new {
                        protocolVersion = "2025-11-25", capabilities = new object(),
                        clientInfo = new { name = "clip-desktop", version = "1.0" }
                    }, 15000);
                    Write(process, new { jsonrpc = "2.0", method = "notifications/initialized" });
                    bool manual = false;
                    while (!disposed)
                    {
                        string tool = manual ? "refresh_clip_status" : "get_clip_status";
                        var result = Request(process, "tools/call", new { name = tool, arguments = new object() }, 120000);
                        Snapshot snapshot = result.structuredContent;
                        if (snapshot == null || String.IsNullOrEmpty(snapshot.status)) throw new InvalidDataException();
                        Details details;
                        if (result._meta != null && result._meta.TryGetValue("clip-monitor/details", out details) && details != null)
                        {
                            snapshot.issues = details.issues ?? snapshot.issues;
                            snapshot.trend = details.trend ?? snapshot.trend;
                            snapshot.alerts = details.alerts ?? snapshot.alerts;
                        }
                        Publish(snapshot);
                        manual = refresh.WaitOne(PollMs);
                    }
                }
                finally
                {
                    // EOF lets the server finish its own cleanup. Bound the wait during a slow sample.
                    try { process.StandardInput.Close(); } catch (IOException) { }
                    try
                    {
                        if (!process.WaitForExit(700)) process.Kill();
                    }
                    catch (InvalidOperationException) { }
                }
            }
        }

        void Write(Process process, object message)
        {
            var bytes = Encoding.UTF8.GetBytes(json.Serialize(message) + "\n");
            var input = process.StandardInput.BaseStream;
            input.Write(bytes, 0, bytes.Length);
            input.Flush();
        }

        Result Request(Process process, string method, object parameters, int timeout)
        {
            int id = ++sequence;
            Write(process, new { jsonrpc = "2.0", id, method, @params = parameters });
            var line = process.StandardOutput.ReadLineAsync();
            if (!line.Wait(timeout, stop.Token)) throw new TimeoutException();
            if (line.Result == null) throw new EndOfStreamException();
            var reply = json.Deserialize<Reply>(line.Result);
            if (reply == null || reply.id != id || reply.result == null) throw new InvalidDataException();
            return reply.result;
        }
    }
}
