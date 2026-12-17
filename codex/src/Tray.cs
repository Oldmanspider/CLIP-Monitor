using System;
using System.Drawing;
using System.Runtime.InteropServices;
using System.Windows.Threading;
using Forms = System.Windows.Forms;

namespace ClipDesktop
{
    internal sealed partial class PanelWindow
    {
        Forms.NotifyIcon trayIcon;
        Forms.ContextMenu trayMenu;
        Icon trayImage;

        [DllImport("user32.dll", EntryPoint = "GetWindowLongW")]
        static extern int GetWindowLong(IntPtr handle, int index);
        [DllImport("user32.dll", EntryPoint = "SetWindowLongW")]
        static extern int SetWindowLong(IntPtr handle, int index, int value);

        void ToggleVisibility()
        {
            if (editor != null) { editor.Activate(); return; }
            if (IsVisible) {
                if (!TrayReady) { Close(); return; }
                if (down.HasValue) EndMove(false);
                Hide();
                if (motion != null) FinishMorph();
            } else {
                Show();
                Activate();
            }
        }

        internal bool TrayReady
        {
            get { return trayIcon != null && trayIcon.Visible; }
        }

        // Dispatch after the shell has closed its menu. In particular, don't
        // destroy the menu or start a modal dialog while it is still tracking.
        void RunTrayAction(Action action)
        {
            if (closed || Dispatcher.HasShutdownStarted) return;
            Dispatcher.BeginInvoke(DispatcherPriority.Normal, new Action(delegate {
                if (closed || !TrayReady) return;
                if (editor != null) { editor.Activate(); return; }
                action();
            }));
        }

        Forms.MenuItem TrayItem(string label, Action action)
        {
            return new Forms.MenuItem(label, delegate { RunTrayAction(action); });
        }

        internal void InitializeTray()
        {
            if (closed || TrayReady) return;
            try {
                string executable = typeof(PanelWindow).Assembly.Location;
                trayImage = System.Drawing.Icon.ExtractAssociatedIcon(executable)
                    ?? (Icon)SystemIcons.Application.Clone();

                var visible = TrayItem("显示悬浮窗", ToggleVisibility);
                var layout = TrayItem("展开面板", delegate {
                    if (IsVisible) Toggle();
                    else Reveal();
                });
                var pin = TrayItem("保持置顶", Pin);
                var refresh = TrayItem("立即刷新", RefreshData);
                var appearance = TrayItem("外观设置", delegate {
                    if (!IsVisible) ToggleVisibility();
                    Edit();
                });
                var exit = TrayItem("退出 CLIP Monitor", Close);
                trayMenu = new Forms.ContextMenu(new[] {
                    visible, layout, pin, new Forms.MenuItem("-"),
                    refresh, appearance, new Forms.MenuItem("-"), exit
                });
                trayMenu.Popup += delegate {
                    visible.Text = IsVisible ? "隐藏悬浮窗" : "显示悬浮窗";
                    layout.Text = !IsVisible ? "显示完整面板" :
                        (WantsCapsule ? "展开面板" : "收起为灵动岛");
                    pin.Checked = Topmost;
                    refresh.Enabled = !busy;
                };

                // NotifyIcon owns a hidden helper window for Explorer restart
                // notifications. WPF already pumps this thread's messages.
                trayIcon = new Forms.NotifyIcon();
                trayIcon.Icon = trayImage;
                trayIcon.ContextMenu = trayMenu;
                trayIcon.MouseClick += delegate(object sender, Forms.MouseEventArgs e) {
                    if (e.Button == Forms.MouseButtons.Left) RunTrayAction(ToggleVisibility);
                };
                UpdateTrayText();
                trayIcon.Visible = true;
                // ShowInTaskbar also supplies an invisible owner. Keep the
                // widget out of both the taskbar and the Alt+Tab list.
                const int exStyle = -20, toolWindow = 0x80, appWindow = 0x40000;
                int style = GetWindowLong(hostHandle, exStyle);
                SetWindowLong(hostHandle, exStyle, (style | toolWindow) & ~appWindow);
            } catch (Exception) {
                DisposeTray();
                // A failed notification area must not strand a hidden window.
                ShowInTaskbar = true;
            }
        }

        internal void UpdateTrayText()
        {
            if (trayIcon == null || closed) return;
            // .NET Framework NotifyIcon accepts at most 63 characters.
            string caption = "CLIP Monitor";
            if (data != null) {
                caption += HasQuota(data)
                    ? "  ·  5h " + Pct(data.five) + "  ·  7d " + Pct(data.week)
                    : "  ·  " + StateLabel();
            }
            if (caption.Length > 63) caption = caption.Substring(0, 62) + "…";
            if (trayIcon.Text != caption) trayIcon.Text = caption;
        }

        internal void DisposeTray()
        {
            if (trayIcon != null) {
                trayIcon.Visible = false;
                trayIcon.ContextMenu = null;
                trayIcon.Dispose();
                trayIcon = null;
            }
            if (trayMenu != null) { trayMenu.Dispose(); trayMenu = null; }
            if (trayImage != null) { trayImage.Dispose(); trayImage = null; }
        }
    }
}
