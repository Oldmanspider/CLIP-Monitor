using System;
using System.Linq;
using System.Globalization;
using System.Windows;
using System.Windows.Automation;
using System.Windows.Controls;
using System.Windows.Controls.Primitives;
using System.Windows.Input;
using System.Windows.Markup;
using System.Windows.Media;
using System.Windows.Shapes;
using System.Windows.Media.Animation;

namespace ClipDesktop
{
    internal sealed partial class PanelWindow
    {
        Color fg, bg;
        Brush ink, sub, line, mint, lilac, recovery, warn;
        static readonly CultureInfo Invariant = CultureInfo.InvariantCulture;
        static Color Parse(string color) { return (Color)ColorConverter.ConvertFromString(color); }
        static SolidColorBrush Tone(Color c, double opacity)
        {
            var b = new SolidColorBrush(c) { Opacity = opacity };
            b.Freeze();
            return b;
        }
        void ApplyColors()
        {
            var c = prefs.Colors.Select(Parse).ToArray();
            fg = c[3]; bg = c[4];
            ink = Tone(fg, 1); sub = Tone(fg, .68); line = Tone(fg, .115);
            mint = Tone(c[0], 1); lilac = Tone(c[1], 1); recovery = Tone(c[2], 1);
            warn = Tone(Parse(bg.R + bg.G + bg.B > 420 ? "#A43228" : "#FF9985"), 1);
        }

        static TextBlock Text(string value, double size, Brush color, bool strong = false)
        {
            return new TextBlock { Text = value, FontSize = size, Foreground = color,
                FontWeight = strong ? FontWeights.SemiBold : FontWeights.Normal,
                TextTrimming = TextTrimming.CharacterEllipsis, VerticalAlignment = VerticalAlignment.Center };
        }
        static StackPanel Row(params UIElement[] children)
        {
            var p = new StackPanel { Orientation = Orientation.Horizontal, VerticalAlignment = VerticalAlignment.Center };
            foreach (var item in children) p.Children.Add(item);
            return p;
        }
        static DockPanel Pair(FrameworkElement left, FrameworkElement right)
        {
            var panel = new DockPanel();
            DockPanel.SetDock(right, Dock.Right);
            panel.Children.Add(right);
            panel.Children.Add(left);
            return panel;
        }
        static T MarginOf<T>(T e, double l, double t = 0, double r = 0, double b = 0) where T : FrameworkElement
        {
            e.Margin = new Thickness(l, t, r, b);
            return e;
        }
        static Border Dot(Brush color, double d)
        {
            return new Border { Background = color, Width = d, Height = d, CornerRadius = new CornerRadius(d / 2),
                VerticalAlignment = VerticalAlignment.Center };
        }
        static FrameworkElement Symbol(string commands, Brush color, double size = 16, double stroke = 1.8)
        {
            var c = new Canvas { Width = 24, Height = 24 };
            c.Children.Add(new Path { Data = Geometry.Parse(commands), Stroke = color, StrokeThickness = stroke,
                StrokeStartLineCap = PenLineCap.Round, StrokeEndLineCap = PenLineCap.Round, StrokeLineJoin = PenLineJoin.Round });
            return new Viewbox { Child = c, Width = size, Height = size, VerticalAlignment = VerticalAlignment.Center };
        }
        const string Wave = "M3,10V14 M7.5,6V18 M12,3V21 M16.5,7V17 M21,10V14";
        const string Clock = "M12,2 A10,10 0 1 1 11.99,2 M12,6.5V12L15.5,14.5";
        const string Cycle = "M20.7,10A9,9 0 0 0 4,7L3,10 M3,4V10H9 M3.3,14A9,9 0 0 0 20,17L21,14 M21,20V14H15";
        const string Gear = "M9.5,4L10,2H14L14.5,4L17,5.5L19,5L21,8.5L19.5,10V14L21,15.5L19,19L17,18.5L14.5,20L14,22H10L9.5,20L7,18.5L5,19L3,15.5L4.5,14V10L3,8.5L5,5L7,5.5Z M12,8.6A3.4,3.4 0 1 1 11.99,8.6";
        const string Tack = "M6,3H18 M8,3V10L5,14V15H19V14L16,10V3 M12,15V22";
        const string Fold = "M5.5,15L12,8.5L18.5,15";
        const string Cross = "M6,6L18,18 M18,6L6,18";

        static readonly ControlTemplate Circle = (ControlTemplate)XamlReader.Parse(@"
          <ControlTemplate xmlns='http://schemas.microsoft.com/winfx/2006/xaml/presentation' TargetType='Button'>
            <Border x:Name='Outer' xmlns:x='http://schemas.microsoft.com/winfx/2006/xaml'
               CornerRadius='15' Background='{TemplateBinding Background}' BorderThickness='1'>
              <ContentPresenter HorizontalAlignment='Center' VerticalAlignment='Center'/>
            </Border>
            <ControlTemplate.Triggers>
              <Trigger Property='IsMouseOver' Value='True'><Setter TargetName='Outer' Property='Background' Value='#308E99AC'/></Trigger>
              <Trigger Property='IsKeyboardFocused' Value='True'><Setter TargetName='Outer' Property='BorderBrush' Value='#9995A1AF'/></Trigger>
              <Trigger Property='IsPressed' Value='True'><Setter TargetName='Outer' Property='Opacity' Value='.58'/></Trigger>
            </ControlTemplate.Triggers>
          </ControlTemplate>");
        Button ActionButton(string title, string shape, Action act, bool highlight = false)
        {
            var icon = Symbol(shape, highlight ? mint : Tone(fg, .82), 16, 1.9);
            var button = new Button { Content = icon, ToolTip = shape == Fold ? null : title, Width = 29, Height = 29,
                Background = Tone(highlight ? Parse(prefs.Colors[0]) : fg, highlight ? .13 : .055),
                Cursor = Cursors.Hand, Template = Circle, Margin = new Thickness(4, 0, 0, 0) };
            AutomationProperties.SetName(button, title);
            ToolTipService.SetInitialShowDelay(button, 1000);
            ToolTipService.SetBetweenShowDelay(button, 0);
            button.Click += delegate { act(); };
            if (shape == Cycle && busy) {
                button.IsEnabled = false;
                icon.RenderTransformOrigin = new Point(.5,.5);
                var turn = new RotateTransform(0);
                icon.RenderTransform = turn;
                turn.BeginAnimation(RotateTransform.AngleProperty, new DoubleAnimation(0, 360,
                    new Duration(TimeSpan.FromSeconds(.9))) { RepeatBehavior = RepeatBehavior.Forever });
            }
            return button;
        }

        void OpenMenu()
        {
            var menu = new ContextMenu { Placement = PlacementMode.MousePoint, FontSize = 13,
                FontFamily = new FontFamily("Microsoft YaHei UI") };
            Action<string, Action> add = (s, action) => {
                var i = new MenuItem { Header = s, Padding = new Thickness(6, 5, 18, 5) };
                i.Click += delegate { action(); };
                menu.Items.Add(i);
            };
            add(WantsCapsule ? "展开面板" : "收起为灵动岛", Toggle);
            add(prefs.Pinned ? "取消置顶" : "窗口置顶", Pin);
            add("立即刷新", RefreshData);
            add("外观设置", Edit);
            menu.Items.Add(new Separator());
            if (TrayReady) add("隐藏到系统托盘", ToggleVisibility);
            add("退出 CLIP Monitor", Close);
            menu.IsOpen = true;
        }

        static string Pct(double? n) { return n.HasValue ? n.Value.ToString("0.#", Invariant) + "%" : "—"; }
        static string Stamp(long time)
        {
            DateTime dt = DateTimeOffset.FromUnixTimeMilliseconds(time).LocalDateTime;
            var prefix = dt.Date == DateTime.Today ? "" : dt.Date == DateTime.Today.AddDays(1) ? "明日 " : dt.ToString("M/d ");
            return prefix + dt.ToString("HH:mm");
        }
        static string DurationText(int min, bool compact)
        {
            var h = min / 60;
            return (h > 0 ? h + (compact ? "h " : " 小时 ") : "") + min % 60 + (compact ? "m" : " 分钟");
        }
        string StateLabel()
        {
            if (busy) return "刷新中";
            switch (data.status) {
                case "loading": return "读取中";
                case "offline": return "已离线";
                case "setup": return "待配置";
                case "error": return "读取失败";
                default: return data.total + " 个账号";
            }
        }
        FrameworkElement Heading()
        {
            var brand = Text("CLIP", 17, ink, true);
            var label = Text(StateLabel(), 12, sub);
            label.ToolTip = data.at.HasValue ? "上次更新 " + Stamp(data.at.Value) : StateLabel();
            var bar = Row(Symbol(Wave, mint, 23, 2.6), MarginOf(brand, 7), MarginOf(label, 10, 2));
            var commands = Row(ActionButton("立即刷新", Cycle, RefreshData),
                ActionButton(prefs.Pinned ? "取消置顶" : "窗口置顶", Tack, Pin, prefs.Pinned),
                ActionButton("外观设置", Gear, Edit), ActionButton("收起为灵动岛", Fold, Toggle),
                ActionButton(TrayReady ? "隐藏到系统托盘" : "退出 CLIP Monitor", Cross, ToggleVisibility));
            return MarginOf(Pair(bar, commands), 0, 0, 0, 18);
        }
        FrameworkElement Meter(string label, double? amount, Brush color)
        {
            var panel = new StackPanel();
            var name = Row(Text(label, 14, ink));
            if (amount < 20) name.Children.Add(MarginOf(Text("偏低", 11, warn, true), 8, 1));
            panel.Children.Add(Pair(name, Text(Pct(amount), 21, color, true)));
            double fraction = Clamp(amount.GetValueOrDefault() / 100, 0, 1);
            var track = new Grid { Height = 7 };
            track.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(fraction, GridUnitType.Star) });
            track.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1 - fraction, GridUnitType.Star) });
            track.Children.Add(new Border { Background = color, CornerRadius = new CornerRadius(4) });
            panel.Children.Add(MarginOf(new Border { Background = line, Child = track,
                CornerRadius = new CornerRadius(4) }, 0, 7));
            return panel;
        }
        FrameworkElement Ring(double? pct, Brush color, double size, double weight)
        {
            var grid = new Grid { Width = size, Height = size };
            grid.Children.Add(new Ellipse { Stroke = line, StrokeThickness = weight });
            var value = Clamp(pct.GetValueOrDefault(), 0, 100);
            double r = (size - weight) / 2, mid = size / 2, a = value * Math.PI / 50;
            if (value >= 99.99) grid.Children.Add(new Ellipse { Stroke = color, StrokeThickness = weight });
            else if (value > 0) {
                var g = new StreamGeometry();
                using (var ctx = g.Open()) {
                    ctx.BeginFigure(new Point(mid, mid - r), false, false);
                    ctx.ArcTo(new Point(mid + r * Math.Sin(a), mid - r * Math.Cos(a)), new Size(r, r),
                        0, value > 50, SweepDirection.Clockwise, true, false);
                }
                grid.Children.Add(new Path { Stroke = color, Data = g, StrokeThickness = weight,
                    StrokeStartLineCap = PenLineCap.Round, StrokeEndLineCap = PenLineCap.Round });
            }
            return grid;
        }
        FrameworkElement Meters()
        {
            if (prefs.Layout == 1) {
                var dial = new Grid();
                dial.Children.Add(Ring(data.five, mint, 130, 11));
                dial.Children.Add(Ring(data.week, lilac, 96, 10));
                dial.Children.Add(Symbol(Wave, ink, 31, 2.5));
                var legend = new StackPanel { VerticalAlignment = VerticalAlignment.Center };
                legend.Children.Add(Row(Dot(mint, 7), MarginOf(Text("5 小时额度", 13, sub), 7)));
                legend.Children.Add(Text(Pct(data.five), 25, data.five < 20 ? warn : mint, true));
                legend.Children.Add(MarginOf(Row(Dot(lilac, 7), MarginOf(Text("每周额度", 13, sub), 7)), 0, 9));
                legend.Children.Add(Text(Pct(data.week), 25, data.week < 20 ? warn : lilac, true));
                var group = Row(dial, MarginOf(legend, 34));
                group.HorizontalAlignment = HorizontalAlignment.Center;
                return group;
            }
            var p = new StackPanel();
            p.Children.Add(Meter("5 小时额度", data.five, mint));
            p.Children.Add(MarginOf(Meter("每周额度", data.week, lilac), 0, 15));
            return p;
        }

        FrameworkElement Trend(double[] values)
        {
            const int w = 96, h = 34;
            var canvas = new Canvas { Width = w, Height = h, ToolTip = "近 60 分钟累计消耗" };
            double min = values.Min(), max = values.Max();
            var path = new Polyline { Stroke = mint, StrokeThickness = 1.8, StrokeLineJoin = PenLineJoin.Round };
            for (int i = 0; i < values.Length; i++) {
                double y = max == min ? h - 3 : h - 3 - (h - 6) * (values[i] - min) / (max - min);
                path.Points.Add(new Point(i * (w - 4.0) / (values.Length - 1) + 2, y));
            }
            var fill = new Polygon { Points = path.Points.Clone() };
            fill.Points.Add(new Point(w - 2, h)); fill.Points.Add(new Point(2, h));
            var c = Parse(prefs.Colors[0]);
            fill.Fill = new LinearGradientBrush(Color.FromArgb(65, c.R, c.G, c.B), Color.FromArgb(0, c.R, c.G, c.B), 90);
            canvas.Children.Add(fill);
            canvas.Children.Add(path);
            var point = Dot(mint, 5);
            Canvas.SetLeft(point, w - 4.5);
            Canvas.SetTop(point, path.Points.Last().Y - 2.5);
            canvas.Children.Add(point);
            return canvas;
        }
        FrameworkElement Forecast(bool wide)
        {
            var left = new StackPanel();
            left.Children.Add(Row(Symbol(Clock, sub, 16), MarginOf(Text("全池预计可用时长", 13, sub), 6)));
            if (data.minutes.HasValue) {
                int m = data.minutes.Value;
                var value = Row();
                if (m >= 60) {
                    value.Children.Add(Text((m / 60).ToString(), 29, ink, true));
                    value.Children.Add(MarginOf(Text("小时", 13, sub), 5, 10, 8));
                }
                value.Children.Add(Text((m % 60).ToString(), 29, ink, true));
                value.Children.Add(MarginOf(Text("分钟", 13, sub), 5, 10));
                left.Children.Add(value);
                left.Children.Add(Text(m == 0 ? "当前无可用账号" : data.at.HasValue ?
                    "预计 " + Stamp(data.at.Value + m * 60000L) + " 耗尽" : data.reason, 12, sub));
            } else {
                left.Children.Add(MarginOf(Text("暂无预测", 21, ink, true), 0, 6, 0, 3));
                left.Children.Add(Text(data.reason == "学习中" ? "正在积累消耗记录" : data.reason, 12, sub));
            }
            var chart = new StackPanel { VerticalAlignment = VerticalAlignment.Bottom };
            if (!wide && data.trend != null && data.trend.Length >= 2)
                chart.Children.Add(Trend(data.trend));
            if (data.rate.HasValue) chart.Children.Add(MarginOf(Text("消耗 " + Pct(data.rate) + " / 小时", 11, sub), 0, 4));
            return Pair(left, chart);
        }
        FrameworkElement Schedule()
        {
            var items = new StackPanel();
            items.Children.Add(Pair(Row(Symbol(Cycle, recovery, 16),
                MarginOf(Text("即将恢复", 14, ink, true), 7)), Text("5 小时额度", 12, sub)));
            if (data.events == null || data.events.Length == 0)
                items.Children.Add(MarginOf(Text("暂无恢复时间", 13, sub), 0, 10));
            else foreach (var item in data.events.Take(3)) {
                int min = (int)Math.Ceiling((item.at - Now) / 60000d);
                var time = Row(Dot(recovery, 5), MarginOf(Text(Stamp(item.at), 15, ink, true), 9));
                var eta = Text(min <= 0 ? "待更新" : DurationText(min, false) + "后", 12, sub);
                eta.HorizontalAlignment = HorizontalAlignment.Center;
                var row = Pair(eta, Text("+" + item.gain.ToString("0.0", Invariant) + "%", 15, recovery, true));
                DockPanel.SetDock(time, Dock.Left);
                row.Children.Insert(0, time);
                items.Children.Add(MarginOf(row, 0, 11));
            }
            return items;
        }

        Border Rule() { return new Border { Background = line, Height = 1, Margin = new Thickness(0, 18, 0, 17) }; }
        FrameworkElement Banner(string message, Brush color)
        {
            var text = Text(message, 13, color);
            text.TextWrapping = TextWrapping.Wrap;
            text.LineHeight = 20;
            return new Border { Child = text, CornerRadius = new CornerRadius(10), Background = Tone(fg, .06),
                Padding = new Thickness(12, 9, 12, 9), Margin = new Thickness(0, 0, 0, 10) };
        }
        FrameworkElement FullPanel(bool wide)
        {
            var content = new StackPanel { Margin = new Thickness(22, 19, 22, 17) };
            content.Children.Add(Heading());
            if (data.status == "loading") content.Children.Add(Banner("正在读取本机 CLIP 额度…", sub));
            else if (!String.IsNullOrWhiteSpace(data.message)) content.Children.Add(Banner(data.message, warn));
            if (HasQuota(data)) {
                if (wide) {
                    var main = new Grid();
                    main.ColumnDefinitions.Add(new ColumnDefinition());
                    main.ColumnDefinitions.Add(new ColumnDefinition());
                    var left = new StackPanel { Margin = new Thickness(0, 0, 22, 0) };
                    left.Children.Add(Forecast(true));
                    left.Children.Add(MarginOf(Meters(), 0, 9));
                    main.Children.Add(left);
                    var right = new Border { Child = Schedule(), Padding = new Thickness(22, 0, 0, 0),
                        BorderThickness = new Thickness(1, 0, 0, 0), BorderBrush = line };
                    Grid.SetColumn(right, 1);
                    main.Children.Add(right);
                    content.Children.Add(main);
                } else {
                    content.Children.Add(Meters());
                    content.Children.Add(Rule());
                    content.Children.Add(Forecast(false));
                    content.Children.Add(Rule());
                    content.Children.Add(Schedule());
                }
            }
            if (data.issues != null && data.issues.Length > 0) {
                var issueList = new StackPanel();
                foreach (var row in data.issues) issueList.Children.Add(Banner(row.label + "   " + row.message, warn));
                content.Children.Add(MarginOf(new ScrollViewer { Content = issueList, MaxHeight = 121,
                    VerticalScrollBarVisibility = ScrollBarVisibility.Auto }, 0, 14));
            }
            if (saveFailed) content.Children.Add(Banner("窗口设置无法保存，本次仍然有效。", warn));
            if (data.at.HasValue) {
                var updated = DateTimeOffset.FromUnixTimeMilliseconds(data.at.Value).LocalDateTime;
                var foot = Row(Dot(data.status == "ok" && data.issueCount == 0 ? mint : warn, 6),
                    MarginOf(Text("更新于 " + updated.ToString("HH:mm:ss"), 11, sub), 7));
                content.Children.Add(MarginOf(Pair(foot, Text(Topmost ? "已置顶" : "未置顶", 11, sub)), 0, 17));
            }
            return content;
        }

        FrameworkElement Capsule()
        {
            var row = Row();
            Action<double?, string, Brush> group = (n, label, color) => {
                row.Children.Add(Ring(n, color, 19, 2.6));
                row.Children.Add(MarginOf(Text(label, 12, sub), 5, 0, 4));
                row.Children.Add(Text(Pct(n), 14, n < 20 ? warn : color, true));
            };
            group(data.five, "5h", mint);
            row.Children.Add(new Border { Width = 14 });
            group(data.week, "7d", lilac);
            row.Children.Add(new Border { Width = 1, Background = line, Height = 17, Margin = new Thickness(12, 0, 10, 0) });
            bool error = data.status != "ok" || data.issueCount > 0 || !String.IsNullOrEmpty(data.message);
            string detail = data.status != "ok" || busy ? StateLabel() : error ? "有异常" :
                data.minutes.HasValue ? DurationText(data.minutes.Value, true) : "待定";
            row.Children.Add(Symbol(Clock, error ? warn : sub, 15));
            row.Children.Add(MarginOf(Text(detail, 12, error ? warn : ink, true), 5));
            row.HorizontalAlignment = HorizontalAlignment.Center;
            var button = new Border { Child = new Viewbox { StretchDirection = StretchDirection.DownOnly, Child = row },
                Height = 49, Padding = new Thickness(11, 0, 11, 0), Background = Brushes.Transparent, Cursor = Cursors.Hand };
            AutomationProperties.SetHelpText(button, "单击展开 · 拖动移动 · 右键菜单");
            AutomationProperties.SetName(button, "展开 CLIP 额度面板");
            return button;
        }
    }
}
