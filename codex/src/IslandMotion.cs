using System;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Documents;
using System.Windows.Media;
using System.Windows.Input;
using System.Runtime.InteropServices;

namespace ClipDesktop
{
    internal sealed partial class PanelWindow
    {
        // One live outline for both modes. Its drawing bounds can change without
        // remeasuring a single text block, graph or button.
        sealed class Chrome : FrameworkElement
        {
            public readonly RectangleGeometry Body = new RectangleGeometry();
            readonly RectangleGeometry face = new RectangleGeometry();
            readonly RectangleGeometry[] depth = new RectangleGeometry[9];
            Brush fill;
            Pen rim;
            readonly Brush[] shadows = new Brush[9];

            public Chrome()
            {
                for (int i = 0; i < shadows.Length; i++) {
                    shadows[i] = Tone(Colors.Black, .056 * Math.Exp(-.29 * i));
                    depth[i] = new RectangleGeometry();
                }
            }
            public void SetStyle(Color bg, Color fg, double opacity)
            {
                if (fill != null && ((SolidColorBrush)fill).Color == bg && fill.Opacity == opacity &&
                    ((SolidColorBrush)rim.Brush).Color == fg) return;
                fill = Tone(bg, opacity);
                rim = new Pen(Tone(fg, .13), 1);
                rim.Freeze();
                InvalidateVisual();
            }
            static void Place(RectangleGeometry g, Rect bounds, double radius)
            {
                g.Rect = bounds;
                g.RadiusX = g.RadiusY = radius;
            }
            public void SetShape(Rect rect, double radius)
            {
                Place(Body, rect, radius);
                if (fill.Opacity > .96) {
                    for (int i = 0; i < depth.Length; i++) {
                        Rect r = rect;
                        r.Inflate(i + .5, i + .5);
                        r.Offset(0, 2.5);
                        Place(depth[i], r, radius + i);
                    }
                }
                rect.Inflate(-.5, -.5);
                Place(face, rect, radius - .5);
            }
            protected override void OnRender(DrawingContext dc)
            {
                if (fill == null) return;
                // The retained drawing and the content clip are updated together.
                if (fill.Opacity > .96)
                    for (int i = depth.Length - 1; i >= 0; i--) dc.DrawGeometry(shadows[i], null, depth[i]);
                dc.DrawGeometry(fill, rim, face);
            }
        }

        // Exact underdamped oscillator, in seconds. Retargeting keeps both
        // displacement and velocity, even when an opening is interrupted.
        sealed class Spring
        {
            public double Value, Speed;
            public Spring(double initial) { Value = initial; }
            public void Step(double goal, double omega, double damping, double dt)
            {
                double a = omega * damping, b = omega * Math.Sqrt(1 - damping * damping);
                double x = Value - goal, v = Speed;
                double decay = Math.Exp(-a * dt), s = Math.Sin(b * dt) / b, c = Math.Cos(b * dt);
                Value = goal + decay * (x * c + (v + a * x) * s);
                Speed = decay * (v * c - (a * v + omega * omega * x) * s);
            }
            public void Settle(double goal, double remaining, double dt)
            {
                // Fade the *residual*, not the view. The ratio makes the
                // correction independent of how many display frames elapsed.
                if (remaining >= .105) return;
                double fraction = Ramp(.018, .105, remaining);
                double previous = Ramp(.018, .105, remaining + dt);
                double factor = previous > 0 ? fraction / previous : 0;
                Value = goal + (Value - goal) * factor;
                Speed *= factor;
            }
        }

        sealed class Layer
        {
            public bool Small;
            public Rect Box;
            public FrameworkElement View;
            public StackPanel Sections;
            public TranslateTransform Transform = new TranslateTransform();
            public TranslateTransform[] Offsets;
            public TranslateTransform Brand, Controls;
        }
        sealed class Motion
        {
            public Layer Pill, Panel;
            public Spring Horizontal, Vertical, Reveal;
            public bool Closing;
            public bool Resizing;
            public double Elapsed;
            public bool Dirty;
            public Motion(Layer from, Layer to)
            {
                Resizing = from.Small == to.Small;
                Pill = from.Small || Resizing ? from : to;
                Panel = from.Small || Resizing ? to : from;
                Closing = !Resizing && to.Small;
                double start = from.Small || Resizing ? 0 : 1;
                Horizontal = new Spring(start);
                Vertical = new Spring(start);
                Reveal = new Spring(start);
            }
        }

        readonly Chrome outline = new Chrome();
        readonly Canvas layers = new Canvas();
        Layer resting, alternate;
        Motion motion;
        bool saveAfterMotion, deferredRender;
        TimeSpan? lastPresentation;
        bool WantsCapsule { get { return prefs.Mini && noticeUntil < Now; } }

        Rect OutlineBounds()
        {
            Rect rect = outline.Body.Rect;
            rect.Offset(Left, Top);
            return rect;
        }

        [DllImport("user32.dll", SetLastError = true)]
        static extern bool SetWindowPos(IntPtr hwnd, IntPtr after, int x, int y,
                                        int width, int height, uint flags);

        static double Snap(double value, double min, double max, double scale)
        {
            return Math.Round(Clamp(value, min, max) * scale) / scale;
        }

        // A transparent layered HWND can flash if DWM is asked to resize or
        // relocate it as WPF presents the last frame. Reserve the same canvas
        // in both modes. Its unpainted pixels have alpha zero.
        void PlaceHost(Rect area)
        {
            bool wide = prefs.Layout == 2 && area.Width >= 714;
            double w = Math.Min(area.Width, wide ? 746 : 450);
            double h = Math.Min(area.Height, wide ? 648 : 748);
            double x = prefs.X.HasValue ? prefs.X.Value - BorderSpace - (w - 2*BorderSpace) * prefs.AlignX : area.Right - w - 10;
            double y = prefs.Y.HasValue ? prefs.Y.Value - (h - 2*BorderSpace) * prefs.AlignY : area.Top + 26;
            x = Snap(x, area.Left, area.Right - w, scaleX);
            y = Snap(y, area.Top, area.Bottom - h, scaleY);
            if (Width != w) Width = w;
            if (Height != h) Height = h;
            if (Math.Abs(Left - x) * scaleX < .5 && Math.Abs(Top - y) * scaleY < .5) return;
            if (hostHandle != IntPtr.Zero && IsVisible) {
                // WM_MOVE synchronizes WPF's Left/Top. A single call prevents
                // presenting an intermediate frame with only X or Y updated.
                const uint noSize = 1, noZOrder = 4, noActivate = 16, noOwnerZOrder = 512;
                if (SetWindowPos(hostHandle, IntPtr.Zero, (int)Math.Round(x * scaleX),
                    (int)Math.Round(y * scaleY), 0, 0, noSize | noZOrder | noActivate | noOwnerZOrder)) return;
            }
            if (Left != x) Left = x;
            if (Top != y) Top = y;
        }

        Rect LayerBox(Rect area, double w, double h)
        {
            double x = prefs.X.HasValue ? prefs.X.Value - w * prefs.AlignX : area.Right - w - BorderSpace - 10;
            double y = (prefs.Y.HasValue ? prefs.Y.Value - h * prefs.AlignY : area.Top + 26) + BorderSpace;
            return BoundBox(area, x, y, w, h);
        }

        Rect BoundBox(Rect area, double x, double y, double w, double h)
        {
            return new Rect(
                Snap(x, area.Left + BorderSpace, area.Right - w - BorderSpace, scaleX),
                Snap(y, area.Top + BorderSpace, area.Bottom - h - BorderSpace, scaleY), w, h);
        }

        IntPtr HitTestWindow(IntPtr hwnd, int message, IntPtr wp, IntPtr lp, ref bool handled)
        {
            const int wmNcHitTest = 0x0084;
            if (message == wmNcHitTest && active && !IsMouseCaptured) {
                long xy = lp.ToInt64();
                var point = PointFromScreen(new Point(unchecked((short)xy), unchecked((short)(xy >> 16))));
                if (!outline.Body.FillContains(point)) {
                    handled = true;
                    return new IntPtr(-1); // HTTRANSPARENT, including the shadow.
                }
            }
            return IntPtr.Zero;
        }

        Layer BuildLayer(bool small, Rect area)
        {
            bool wide = !small && prefs.Layout == 2 && area.Width >= 714;
            double available = Math.Max(180, Width - BorderSpace * 2 - 2);
            double maxHeight = Math.Max(95, Height - BorderSpace * 2 - 4);
            FrameworkElement view = small ? Capsule() : FullPanel(wide);
            // Match the host before the off-tree measure. Inheriting YaHei and
            // Display metrics later would make the footer grow beyond its slot.
            view.SetValue(TextElement.FontFamilyProperty, FontFamily);
            view.SetValue(TextElement.FontSizeProperty, FontSize);
            view.UseLayoutRounding = UseLayoutRounding;
            TextOptions.SetTextFormattingMode(view, TextOptions.GetTextFormattingMode(this));
            var sections = view as StackPanel;
            double margin = view.Margin.Left + view.Margin.Right;
            view.Width = Math.Min(available - margin, small ? 322 : wide ? 676 : 380);
            Size unlimited = new Size(Double.PositiveInfinity, Double.PositiveInfinity);
            view.Measure(unlimited);
            if (view.DesiredSize.Height > maxHeight) {
                double total = view.DesiredSize.Width;
                view.Width = double.NaN;
                view = new ScrollViewer { Content = view, Width = total, MaxHeight = maxHeight,
                    VerticalScrollBarVisibility = ScrollBarVisibility.Auto,
                    HorizontalScrollBarVisibility = ScrollBarVisibility.Disabled, PanningMode = PanningMode.VerticalOnly };
                view.Measure(unlimited);
            }
            // Wrap margins so scaling/translation pivot about the complete layout.
            var wrapper = new Border { Child = view, Width = Math.Ceiling(view.DesiredSize.Width), Height = Math.Ceiling(view.DesiredSize.Height) };
            wrapper.Measure(unlimited);
            wrapper.Arrange(new Rect(wrapper.DesiredSize));
            double w = Math.Ceiling(wrapper.Width + 2), h = Math.Ceiling(wrapper.Height + 2);
            var box = LayerBox(area, w, h);
            var l = new Layer { Small = small, Box = box, View = wrapper, Sections = sections };
            wrapper.RenderTransform = l.Transform;
            if (sections != null) {
                l.Offsets = new TranslateTransform[sections.Children.Count];
                for (int i = 0; i < l.Offsets.Length; i++)
                    sections.Children[i].RenderTransform = l.Offsets[i] = new TranslateTransform();
                // Heading() arranges the command buttons at the right and the brand at the left.
                var head = (DockPanel)sections.Children[0];
                head.Children[0].RenderTransform = l.Controls = new TranslateTransform();
                head.Children[1].RenderTransform = l.Brand = new TranslateTransform();
            }
            return l;
        }

        void PrepareChrome()
        {
            ApplyColors();
            if (root.Children.Count == 0) {
                root.Children.Add(outline);
                root.Children.Add(layers);
                layers.Clip = outline.Body;
            }
            outline.SetStyle(bg, fg, Math.Max(.015, 1 - prefs.Transparency / 100d));
        }

        void SetOutline(Rect rect, double radius)
        {
            rect.Offset(-Left, -Top);
            outline.SetShape(rect, Math.Min(radius, Math.Min(rect.Width, rect.Height) * .5));
        }

        static double Ramp(double a, double b, double x)
        {
            double u = Clamp((x - a) / (b - a), 0, 1);
            return u * u * (3 - 2*u);
        }

        void Position(Layer l, double center, double top)
        {
            // Keep glyphs the same size, aligned to physical pixels in both states.
            l.Transform.X = Math.Round((center - Left - l.View.Width * .5) * scaleX) / scaleX;
            l.Transform.Y = Math.Round((top - Top + 1) * scaleY) / scaleY;
        }

        void Rest(Layer l)
        {
            resting = l;
            if (!layers.Children.Contains(l.View)) layers.Children.Add(l.View);
            for (int i = layers.Children.Count - 1; i >= 0; i--) {
                var child = layers.Children[i];
                if (child == l.View) continue;
                if (alternate != null && child == alternate.View) child.Visibility = Visibility.Hidden;
                else layers.Children.RemoveAt(i);
            }
            l.View.Visibility = Visibility.Visible;
            SetOutline(l.Box, l.Small ? l.Box.Height * .5 : 27);
            Position(l, l.Box.X + l.Box.Width * .5, l.Box.Y);
            l.View.Opacity = 1;
            if (l.Sections != null) {
                l.Brand.X = l.Controls.X = 0;
                for (int i = 0; i < l.Offsets.Length; i++) {
                    l.Offsets[i].Y = 0;
                    l.Sections.Children[i].Opacity = 1;
                }
            }
            layers.IsHitTestVisible = true;
            KeyboardNavigation.SetTabNavigation(layers, KeyboardNavigationMode.Continue);
        }

        // Render requests may come from the feed or minute timer in the middle
        // of a transition. Coalesce them without replacing either moving layer.
        void Render()
        {
            if (!active || closed) return;
            if (dragging || down.HasValue) { deferredRender = true; return; }
            deferredRender = false;
            lastMinute = (int)(Now / 60000);
            if (motion != null) {
                motion.Dirty = true;
                if (!motion.Resizing && WantsCapsule != motion.Closing) BeginMorph();
                return;
            }
            if (resting != null && resting.Small != WantsCapsule && IsLoaded &&
                IsVisible && WindowState != WindowState.Minimized && editor == null) {
                BeginMorph();
                return;
            }
            PrepareChrome();
            Rect area = WorkArea();
            PlaceHost(area);
            var next = BuildLayer(WantsCapsule, area);
            // Keep both layouts premeasured. A click only changes transforms
            // and masks; constructing controls happens on data/config changes.
            alternate = BuildLayer(!next.Small, area);
            alternate.View.Visibility = Visibility.Hidden;
            layers.Children.Add(alternate.View);
            if (resting != null && !next.Small && !resting.Small && IsLoaded && IsVisible &&
                !dragging && editor == null && WindowState != WindowState.Minimized &&
                Math.Abs(resting.Box.Height - next.Box.Height) >= 6 &&
                Math.Abs(resting.Box.Width - next.Box.Width) < 1 &&
                Math.Abs(resting.Box.X - next.Box.X) < 1)
                StartMotion(next);
            else Rest(next);
        }

        void BeginMorph()
        {
            bool closing = WantsCapsule;
            if (motion != null) {
                if (motion.Closing != closing) {
                    motion.Closing = closing;
                    motion.Elapsed = 0;
                }
                return;
            }
            if (resting == null || resting.Small == closing) return;
            StartMotion(alternate);
        }

        void StartMotion(Layer next)
        {
            var m = motion = new Motion(resting, next);
            if (!layers.Children.Contains(next.View)) layers.Children.Add(next.View);
            next.View.Visibility = Visibility.Visible;
            next.View.Opacity = 1;
            layers.IsHitTestVisible = false;
            KeyboardNavigation.SetTabNavigation(layers, KeyboardNavigationMode.None);
            if (layers.IsKeyboardFocusWithin) Keyboard.ClearFocus();
            DrawMotion(m);
            if (IsLoaded) {
                lastPresentation = null;
                CompositionTarget.Rendering += OnFrame;
            }
        }

        void OnFrame(object sender, EventArgs e)
        {
            var stamp = ((RenderingEventArgs)e).RenderingTime;
            if (!lastPresentation.HasValue) { lastPresentation = stamp; return; }
            double dt = (stamp - lastPresentation.Value).TotalSeconds;
            lastPresentation = stamp;
            // A delayed compositor frame should not skip the entire transition.
            AdvanceMorph(Math.Min(dt, .045));
        }

        void AdvanceMorph(double seconds)
        {
            var m = motion;
            if (m == null || seconds <= 0) return;
            m.Elapsed += seconds;
            if (m.Resizing) {
                if (m.Elapsed >= .35) { FinishMorph(); return; }
                m.Vertical.Step(1, 21, .875, seconds);
                m.Vertical.Settle(1, .35 - m.Elapsed, seconds);
                DrawMotion(m);
                return;
            }
            double target = m.Closing ? 0 : 1;
            double remaining = (m.Closing ? .40 : .50) - m.Elapsed;
            if (remaining <= 1e-7) { FinishMorph(); return; }
            m.Horizontal.Step(target, m.Closing ? 18.4 : 20.3, .75, seconds);
            m.Vertical.Step(target, m.Closing ? 20.5 : 15.8, m.Closing ? .816 : .77, seconds);
            m.Reveal.Step(target, m.Closing ? 22 : 12.4, .864, seconds);
            m.Horizontal.Settle(target, remaining, seconds);
            m.Vertical.Settle(target, remaining, seconds);
            m.Reveal.Settle(target, remaining, seconds);
            DrawMotion(m);
        }

        void DrawMotion(Motion m)
        {
            Rect a = m.Pill.Box, b = m.Panel.Box;
            if (m.Resizing) {
                double p = m.Vertical.Value;
                double top = a.Y + (b.Y - a.Y) * p;
                double heightNow = a.Height + (b.Height - a.Height) * p;
                double mid = a.X + a.Width * .5;
                SetOutline(new Rect(a.X, top, a.Width, heightNow), 27);
                Position(m.Pill, mid, top);
                Position(m.Panel, mid, top);
                // Rows shared by the two snapshots keep their exact baseline.
                // Both opacities follow the same curve, so there is no dark gap.
                double fade = Ramp(.12, .78, p);
                m.Pill.View.Opacity = 1 - fade;
                m.Panel.View.Opacity = fade;
                return;
            }
            double w = m.Horizontal.Value, h = m.Vertical.Value, inkPhase = m.Reveal.Value;
            double width = Clamp(a.Width + (b.Width - a.Width) * w, a.Width - 5, b.Width + 5);
            double height = Clamp(a.Height + (b.Height - a.Height) * h, a.Height - 5, b.Height + 9);
            // Pin whichever edge has the shorter journey, e.g. grow upwards
            // at the taskbar and leftwards when flush with the right edge.
            double tx = (width - a.Width) / Math.Max(1, b.Width - a.Width);
            double ty = (height - a.Height) / Math.Max(1, b.Height - a.Height);
            double x = a.X + (b.X - a.X) * tx;
            double y = a.Y + (b.Y - a.Y) * ty;
            double center = x + width * .5;
            double t = Clamp(h, 0, 1);
            double radius = (1-t) * a.Height * .5 + t * 27 + 13 * Math.Sin(Math.PI * t);
            SetOutline(new Rect(x, y, width, height), radius);

            var panel = m.Panel;
            // Keep a visible anchor through the handoff. Separate the two
            // baselines before exposing the incoming text. For a wide layout,
            // allow the toolbar to clear the mask before fading the pill.
            double swap = Ramp(.095, .33, inkPhase);
            double inset = Math.Max(0, Math.Round((b.Width - width) * scaleX / 2) / scaleX);
            panel.Brand.X = inset;
            panel.Controls.X = -inset;
            double headRoom = Math.Max(0, height - a.Height);
            double lift = Math.Min(35, headRoom * .46);
            m.Pill.View.Opacity = 1 - swap;
            Position(m.Pill, center, y + lift);
            Position(panel, center, y);
            for (int i = 0; i < panel.Offsets.Length; i++) {
                double depth = (double)i / Math.Max(1, panel.Offsets.Length - 1);
                double visible = i == 0 ? swap : Ramp(.24 + .29 * depth, .39 + .57 * depth, inkPhase);
                if (i > 0) visible *= Ramp(-36, -4, width - b.Width);
                double rowBottom = panel.Sections.Margin.Top + VisualTreeHelper.GetOffset(panel.Sections.Children[i]).Y
                    + panel.Sections.Children[i].RenderSize.Height;
                if (i > 0 && rowBottom > 0 && ((Border)panel.View).Child == panel.Sections)
                    visible *= Ramp(0, 14, height - rowBottom);
                panel.Sections.Children[i].Opacity = visible;
                panel.Offsets[i].Y = Math.Round((1 - visible) * (i == 0 ? -7 : 8 + 12 * depth) * scaleY) / scaleY;
            }
        }

        void StopFrames()
        {
            CompositionTarget.Rendering -= OnFrame;
            lastPresentation = null;
        }

        void FinishMorph()
        {
            StopFrames();
            var m = motion;
            motion = null;
            if (closed || m == null) return;
            if (!m.Resizing) alternate = m.Closing ? m.Panel : m.Pill;
            Rest(m.Closing ? m.Pill : m.Panel);
            if (saveAfterMotion) { saveAfterMotion = false; Save(); }
            if (m.Dirty || resting.Small != WantsCapsule) Render();
        }
    }
}
