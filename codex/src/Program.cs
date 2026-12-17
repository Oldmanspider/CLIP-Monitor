using System;
using System.IO;
using System.Linq;
using System.Text.RegularExpressions;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows;
using System.Windows.Threading;
using System.Security.Principal;
using System.Reflection;
using System.Diagnostics;

[assembly: AssemblyTitle("CLIP Monitor")]
[assembly: AssemblyProduct("CLIP Monitor")]
[assembly: AssemblyDescription("Windows 桌面额度悬浮窗")]
[assembly: AssemblyVersion("1.4.0.0")]

namespace ClipDesktop
{
    internal sealed class Preferences
    {
        public static readonly string[][] Themes = {
            new[] {"灵动岛","#64ECC3","#B2A2FF","#64ECC3","#F8F8FB","#101114"},
            new[] {"极夜","#73DEFF","#B0A2FF","#8AB9FF","#E7F2FF","#0C1830"},
            new[] {"樱花","#AD3766","#7E53A6","#B74855","#45283E","#FFF1F5"},
            new[] {"森林","#66E2AC","#93CDC8","#F2D087","#FAF4DF","#102F28"},
            new[] {"黑金","#EAD29A","#EDAC4D","#FFEBBC","#FFF9ED","#0A0908"},
            new[] {"极简白","#1857AE","#7046B9","#087151","#222C3C","#F5F8FB"},
            new[] {"赛博朋克","#39F5FA","#FF76D9","#B2FF65","#FAF4FF","#1B0C2C"}
        };
        public int Layout { get; set; }
        public string[] Colors { get; set; }
        public int Transparency { get; set; }
        public bool Pinned { get; set; }
        public bool Mini { get; set; }
        // Shared screen anchor for both layouts, top centre for 1.3 settings.
        public double? X { get; set; }
        public double? Y { get; set; }
        public double AlignX { get; set; }
        public double AlignY { get; set; }
        public Preferences() { Colors = Themes[0].Skip(1).ToArray(); Pinned = true; AlignX = .5; }
        public Preferences Copy()
        {
            var p = (Preferences)MemberwiseClone();
            p.Colors = (string[])Colors.Clone();
            return p;
        }

        private static string FileName {
            get { return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                                      "CLIP Monitor", "window.json"); }
        }

        public static Preferences Load()
        {
            try {
                var p = new JavaScriptSerializer().Deserialize<Preferences>(File.ReadAllText(FileName));
                if (p != null && p.Layout >= 0 && p.Layout <= 2 && p.Transparency >= 0 && p.Transparency <= 100 &&
                    p.Colors != null && p.Colors.Length == 5 &&
                    p.Colors.All(c => c != null && Regex.IsMatch(c, @"^#[a-fA-F0-9]{6}$")) &&
                    p.AlignX >= 0 && p.AlignX <= 1 && p.AlignY >= 0 && p.AlignY <= 1 &&
                    (!p.X.HasValue || Math.Abs(p.X.Value) < 100000) &&
                    (!p.Y.HasValue || Math.Abs(p.Y.Value) < 100000)) return p;
            } catch (Exception) { /* New or incomplete settings: use the default appearance. */ }
            return new Preferences();
        }

        public bool Save()
        {
            try {
                Directory.CreateDirectory(Path.GetDirectoryName(FileName));
                string temp = FileName + ".tmp";
                File.WriteAllText(temp, new JavaScriptSerializer().Serialize(this));
                if (File.Exists(FileName)) File.Replace(temp, FileName, null);
                else File.Move(temp, FileName);
                return true;
            } catch (Exception) { return false; }
        }
    }

    internal static class Program
    {
        // AppModel events are machine-wide. Only respond to the packaged
        // desktop app in this interactive session, never a standalone CLI.
        static bool DesktopRunning()
        {
            int session;
            using (var current = Process.GetCurrentProcess()) session = current.SessionId;
            foreach (var name in new[] { "ChatGPT", "Codex" }) {
                bool found = false;
                foreach (var process in Process.GetProcessesByName(name)) {
                    using (process) {
                        if (found) continue;
                        try {
                            if (process.SessionId != session) continue;
                            string path = process.MainModule.FileName;
                            found = path.IndexOf(@"\OpenAI.Codex_", StringComparison.OrdinalIgnoreCase) >= 0 &&
                                path.EndsWith(@"__2p2nqsd0c76g0\app\" + name + ".exe", StringComparison.OrdinalIgnoreCase);
                        } catch (InvalidOperationException) { }
                        catch (System.ComponentModel.Win32Exception) { }
                    }
                }
                if (found) return true;
            }
            return false;
        }

        [STAThread]
        static void Main(string[] args)
        {
            bool automatic = args.Contains("--auto");
            if (automatic && !DesktopRunning()) return;
            string key = @"Local\CLIP.Monitor.Desktop." + WindowsIdentity.GetCurrent().User.Value;
            bool created;
            using (var show = new EventWaitHandle(false, EventResetMode.AutoReset, key + ".Show"))
            using (var gate = new Mutex(true, key + ".Instance", out created)) {
                if (!created) { if (!automatic) show.Set(); return; }
                try {
                    var app = new Application { ShutdownMode = ShutdownMode.OnMainWindowClose };
                    var window = new PanelWindow();
                    app.MainWindow = window;
                    var signal = ThreadPool.RegisterWaitForSingleObject(show, (state, timedOut) => {
                        if (!app.Dispatcher.HasShutdownStarted)
                            app.Dispatcher.BeginInvoke(new Action(window.Reveal));
                    }, null, Timeout.Infinite, false);
                    try { app.Run(window); }
                    finally { signal.Unregister(null); }
                } finally { gate.ReleaseMutex(); }
            }
        }
    }
}
