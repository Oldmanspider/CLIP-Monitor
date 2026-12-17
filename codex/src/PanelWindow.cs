using System;
using System.Collections.Generic;
using System.Linq;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Controls.Primitives;
using System.Windows.Media;
using System.Windows.Input;
using System.Windows.Threading;
using System.Windows.Interop;
using Microsoft.Win32;
using Forms = System.Windows.Forms;

namespace ClipDesktop
{
    internal sealed partial class PanelWindow : Window
    {
        Preferences prefs;
        readonly Feed feed;
        readonly Grid root = new Grid();
        readonly DispatcherTimer tick = new DispatcherTimer { Interval = TimeSpan.FromSeconds(1) };
        readonly HashSet<string> seenAlerts = new HashSet<string>();
        Snapshot data = new Snapshot { status = "loading" };
        Appearance editor;
        bool active, started, closed, dragging, busy, saveFailed;
        IntPtr hostHandle;
        Point? down;
        Point lastCursor;
        Rect grabBox;
        double grabAlignX, grabAlignY;
        bool reverseOnClick;
        long noticeUntil;
        int lastMinute;
        double scaleX = 1, scaleY = 1;
        const int BorderSpace = 12;
        static long Now { get { return DateTimeOffset.UtcNow.ToUnixTimeMilliseconds(); } }
        static bool HasQuota(Snapshot v) { return v.five.HasValue || v.week.HasValue; }

        public PanelWindow()
        {
            prefs = Preferences.Load();
            Title = "CLIP Monitor";
            WindowStyle = WindowStyle.None;
            ResizeMode = ResizeMode.NoResize;
            AllowsTransparency = true;
            Background = null;
            ShowInTaskbar = false;
            WindowStartupLocation = WindowStartupLocation.Manual;
            ShowActivated = false;
            Topmost = prefs.Pinned;
            FontFamily = new FontFamily("Segoe UI, Microsoft YaHei UI");
            UseLayoutRounding = true;
            TextOptions.SetTextFormattingMode(this, TextFormattingMode.Display);
            Content = root;
            Width = 400; Height = 120;
            Left = SystemParameters.WorkArea.Right - Width - 12;
            Top = SystemParameters.WorkArea.Top + 24;

            feed = new Feed(Receive);
            SourceInitialized += delegate {
                var source = (HwndSource)PresentationSource.FromVisual(this);
                hostHandle = source.Handle;
                InitializeTray();
                source.AddHook(HitTestWindow);
                var matrix = source.CompositionTarget.TransformToDevice;
                scaleX = matrix.M11; scaleY = matrix.M22;
                active = true;
                Render();
            };
            Loaded += delegate {
                if (started) return;
                started = true;
                SystemEvents.DisplaySettingsChanged += DisplayChanged;
                SystemParameters.StaticPropertyChanged += WorkAreaChanged;
                tick.Tick += OnTick;
                tick.Start();
                feed.Start();
            };
            Closed += delegate {
                closed = true;
                active = false;
                DisposeTray();
                StopFrames();
                tick.Stop();
                SystemEvents.DisplaySettingsChanged -= DisplayChanged;
                SystemParameters.StaticPropertyChanged -= WorkAreaChanged;
                if (editor == null) Save();
                feed.Dispose();
            };
            PreviewKeyDown += OnKey;
            MouseLeftButtonDown += OnDown;
            MouseMove += OnMove;
            MouseLeftButtonUp += OnUp;
            LostMouseCapture += delegate { if (down.HasValue && !IsMouseCaptured) EndMove(false); };
            MouseRightButtonUp += delegate(object sender, MouseButtonEventArgs e) {
                if (editor == null) { OpenMenu(); e.Handled = true; }
            };
        }

        void OnTick(object sender, EventArgs e)
        {
            if (dragging || down.HasValue || !active) return;
            int minute = (int)(Now / 60000);
            if (lastMinute != minute || (noticeUntil > 0 && noticeUntil < Now)) {
                if (Now > noticeUntil) noticeUntil = 0;
                Render();
            }
        }
        void Receive(Snapshot next)
        {
            if (closed) return;
            bool refresh = busy;
            busy = false;
            bool changed = next.at != data.at || next.status != data.status ||
                next.message != data.message || next.five != data.five || next.week != data.week;
            data = next;
            UpdateTrayText();
            foreach (var a in data.alerts ?? new Alert[0]) {
                if (!String.IsNullOrEmpty(a.id) && seenAlerts.Add(a.id) && Now - a.at < 300000
                    && prefs.Mini && editor == null) noticeUntil = Now + 5000;
            }
            if (changed || refresh || noticeUntil > Now) Render();
        }
        void RefreshData()
        {
            if (busy || !active) return;
            busy = true;
            Render();
            feed.Refresh();
        }
        void Save()
        {
            if (motion != null && !closed) { saveAfterMotion = true; return; }
            if (editor == null) saveFailed = !prefs.Save();
        }
        void Pin()
        {
            Topmost = prefs.Pinned = !prefs.Pinned;
            Save();
            Render();
        }
        void Toggle()
        {
            bool wasMini = WantsCapsule;
            noticeUntil = 0;
            prefs.Mini = !wasMini;
            if (motion != null && !motion.Resizing) BeginMorph();
            else Render();
            Save();
        }
        public void Reveal()
        {
            if (!active || closed) return;
            if (editor != null) { editor.Activate(); return; }
            if (!IsVisible) Show();
            if (WindowState != WindowState.Normal) WindowState = WindowState.Normal;
            if (prefs.Mini) { prefs.Mini = false; noticeUntil = 0; Render(); Save(); }
            else Render();
            Activate();
        }

        void Edit()
        {
            if (editor != null) { editor.Activate(); return; }
            if (motion != null) FinishMorph();
            Preferences original = prefs.Copy();
            editor = new Appearance(prefs, p => { prefs = p; Render(); }) { Owner = this };
            // Leave the panel visible as a live preview when there is room.
            Rect area = WorkArea();
            editor.WindowStartupLocation = WindowStartupLocation.Manual;
            editor.MaxHeight = Math.Max(310, area.Height - 16);
            Rect body = OutlineBounds();
            editor.Left = Clamp(body.Left - editor.Width - 18 >= area.Left ? body.Left - editor.Width - 18 :
                body.Right + 18, area.Left + 6, area.Right - editor.Width - 6);
            editor.Top = Clamp(body.Top - BorderSpace, area.Top + 6, area.Bottom - Math.Min(editor.Height, editor.MaxHeight) - 6);
            bool apply = editor.ShowDialog() == true;
            prefs = apply ? editor.Result.Copy() : original;
            editor = null;
            if (apply) Save();
            Render();
        }

        void OnKey(object sender, KeyEventArgs e)
        {
            if (editor != null) return;
            if (e.Key == Key.F5) RefreshData();
            else if (e.Key == Key.Escape && !WantsCapsule) Toggle();
            else if (e.Key == Key.Enter && WantsCapsule) Toggle();
            else if (e.Key == Key.OemComma && Keyboard.Modifiers == ModifierKeys.Control) Edit();
            else if (e.Key == Key.Apps) OpenMenu();
            else return;
            e.Handled = true;
        }

        // Pointer and grab origin never depend on the moving layered HWND.
        static Point ScreenCursor()
        {
            var cursor = Forms.Cursor.Position;
            return new Point(cursor.X, cursor.Y);
        }

        void OnDown(object sender, MouseButtonEventArgs e)
        {
            if (editor != null || e.Handled || down.HasValue) return;
            if (!outline.Body.FillContains(e.GetPosition(this))) return;
            for (var v = e.OriginalSource as DependencyObject; v != null && v != this; v = VisualTreeHelper.GetParent(v)) {
                if (v is ButtonBase || v is ScrollBar || v is Thumb) return;
                if (!(v is Visual)) return;
            }
            Point cursor = ScreenCursor();
            if (CaptureMouse()) BeginGrab(cursor);
            e.Handled = true;
        }
        void BeginGrab(Point cursor)
        {
            down = lastCursor = cursor;
            reverseOnClick = motion != null && !motion.Resizing;
            grabBox = resting.Box;
            grabAlignX = .5;
            grabAlignY = 0;
            if (motion != null) {
                // Preserve the actual pivot during a gesture, including an
                // expansion growing up from the taskbar or in from a corner.
                // Both endpoints then translate together, even on reversal.
                Rect a = motion.Pill.Box, b = motion.Panel.Box;
                grabBox = motion.Closing ? a : b;
                if (b.Width != a.Width) grabAlignX = Clamp((a.X - b.X) / (b.Width - a.Width), 0, 1);
                if (b.Height != a.Height) grabAlignY = Clamp((a.Y - b.Y) / (b.Height - a.Height), 0, 1);
            }
        }
        void OnMove(object sender, MouseEventArgs e)
        {
            if (!down.HasValue) return;
            if (e.LeftButton != MouseButtonState.Pressed) { EndMove(false); return; }
            MoveTo(ScreenCursor());
        }
        void Reposition(Layer layer, Rect area)
        {
            layer.Box = LayerBox(area, layer.Box.Width, layer.Box.Height);
        }
        void MoveTo(Point cursor)
        {
            if (cursor == lastCursor) return;
            lastCursor = cursor;
            double dx = (cursor.X - down.Value.X) / scaleX;
            double dy = (cursor.Y - down.Value.Y) / scaleY;
            if (!dragging && Math.Abs(dx) < SystemParameters.MinimumHorizontalDragDistance &&
                Math.Abs(dy) < SystemParameters.MinimumVerticalDragDistance) return;
            dragging = true;
            var monitor = Forms.Screen.FromPoint(new System.Drawing.Point((int)cursor.X, (int)cursor.Y));
            Rect area = MonitorArea(monitor);
            Rect box = BoundBox(area, grabBox.X + dx, grabBox.Y + dy, grabBox.Width, grabBox.Height);
            double x = box.Left + box.Width * grabAlignX, y = box.Top + box.Height * grabAlignY - BorderSpace;
            if (prefs.X == x && prefs.Y == y && prefs.AlignX == grabAlignX && prefs.AlignY == grabAlignY) return;
            prefs.X = x;
            prefs.Y = y;
            prefs.AlignX = grabAlignX;
            prefs.AlignY = grabAlignY;

            // Resolve both endpoints now, using the very same constraints as
            // refresh. At the edges the host stops first, the body keeps moving.
            PlaceHost(area);
            Reposition(resting, area);
            Reposition(alternate, area);
            if (motion != null) {
                if (motion.Resizing) Reposition(motion.Panel, area);
                DrawMotion(motion);
            } else {
                SetOutline(resting.Box, resting.Small ? resting.Box.Height * .5 : 27);
                Position(resting, resting.Box.X + resting.Box.Width * .5, resting.Box.Y);
            }
        }
        void OnUp(object sender, MouseButtonEventArgs e)
        {
            if (!down.HasValue) return;
            MoveTo(ScreenCursor());
            EndMove(true);
            e.Handled = true;
        }
        void EndMove(bool click)
        {
            bool moved = dragging;
            bool toggle = !moved && click && (reverseOnClick || WantsCapsule);
            down = null;
            dragging = reverseOnClick = false;
            if (IsMouseCaptured) ReleaseMouseCapture();
            if (closed) return;
            // Dropping is persistence only. Never move the HWND or rebuild
            // the content in the input event that ends the drag.
            if (moved) Save();
            else if (toggle) Toggle();
            if (deferredRender) Dispatcher.BeginInvoke(DispatcherPriority.Background, new Action(delegate {
                if (deferredRender) Render();
            }));
        }

        void DisplayChanged(object sender, EventArgs e) { Dispatcher.BeginInvoke(new Action(Render)); }
        void WorkAreaChanged(object sender, System.ComponentModel.PropertyChangedEventArgs e)
        {
            if (e.PropertyName == "WorkArea") Dispatcher.BeginInvoke(new Action(Render));
        }
        Rect WorkArea()
        {
            var screen = Forms.Screen.PrimaryScreen;
            if (prefs.X.HasValue && prefs.Y.HasValue) {
                var point = new System.Drawing.Point((int)(prefs.X.Value * scaleX), (int)((prefs.Y.Value + BorderSpace) * scaleY));
                screen = Forms.Screen.FromPoint(point);
            }
            return MonitorArea(screen);
        }
        Rect MonitorArea(Forms.Screen screen)
        {
            var area = screen.WorkingArea;
            return new Rect(area.Left / scaleX, area.Top / scaleY, area.Width / scaleX, area.Height / scaleY);
        }
        static double Clamp(double n, double lo, double hi) { return Math.Max(lo, Math.Min(hi, n)); }
    }
}
