using System;
using System.Text.RegularExpressions;
using System.Windows;
using System.Windows.Automation;
using System.Windows.Controls;
using System.Windows.Controls.Primitives;
using System.Windows.Input;
using System.Windows.Interop;
using System.Windows.Markup;
using System.Windows.Media;
using Forms = System.Windows.Forms;

namespace ClipDesktop
{
    internal sealed class Appearance : Window
    {
        static readonly string[] LayoutNames = { "纵向", "双环", "横向" };
        static readonly string[] Parts = { "5 小时额度", "每周额度", "即将恢复", "文字", "面板背景" };
        static readonly Brush Ink = Paint("#F4F5F7"), Muted = Paint("#ACAFBA"), Accent = Paint("#64ECC3"),
            Surface = Paint("#101114"), Field = Paint("#1B1D22"), Edge = Paint("#30333B"), Warning = Paint("#FFB499");
        static readonly ControlTemplate ButtonFace = (ControlTemplate)XamlReader.Parse(@"
            <ControlTemplate xmlns='http://schemas.microsoft.com/winfx/2006/xaml/presentation' TargetType='Button'>
              <Border Name='Face' CornerRadius='10' Background='{TemplateBinding Background}'
                      BorderBrush='{TemplateBinding BorderBrush}' BorderThickness='1'>
                <ContentPresenter HorizontalAlignment='Center' VerticalAlignment='Center'
                                  Margin='{TemplateBinding Padding}'/>
              </Border>
              <ControlTemplate.Triggers>
                <Trigger Property='IsMouseOver' Value='True'><Setter TargetName='Face' Property='Opacity' Value='0.8'/></Trigger>
                <Trigger Property='IsPressed' Value='True'><Setter TargetName='Face' Property='Opacity' Value='0.6'/></Trigger>
                <Trigger Property='IsKeyboardFocused' Value='True'><Setter TargetName='Face' Property='BorderBrush' Value='White'/></Trigger>
                <Trigger Property='IsEnabled' Value='False'><Setter TargetName='Face' Property='Opacity' Value='0.45'/></Trigger>
              </ControlTemplate.Triggers>
            </ControlTemplate>");
        static readonly ControlTemplate SliderFace = (ControlTemplate)XamlReader.Parse(@"
            <ControlTemplate xmlns='http://schemas.microsoft.com/winfx/2006/xaml/presentation'
                             xmlns:x='http://schemas.microsoft.com/winfx/2006/xaml' TargetType='Slider'>
              <ControlTemplate.Resources>
                <ControlTemplate x:Key='Segment' TargetType='RepeatButton'>
                  <Grid Background='Transparent'>
                    <Border Background='{TemplateBinding Background}' CornerRadius='2' Height='4'/>
                  </Grid>
                </ControlTemplate>
              </ControlTemplate.Resources>
              <Grid Height='20' Background='Transparent'>
                <Border Height='4' Margin='6,0' CornerRadius='2' Background='#41454E'/>
                <Track Name='PART_Track'>
                  <Track.DecreaseRepeatButton>
                    <RepeatButton Template='{StaticResource Segment}' Background='#64ECC3' Focusable='False'
                                  Command='{x:Static Slider.DecreaseLarge}'/>
                  </Track.DecreaseRepeatButton>
                  <Track.Thumb>
                    <Thumb Width='16' Height='16' Cursor='Hand'>
                      <Thumb.Template>
                        <ControlTemplate TargetType='Thumb'>
                          <Ellipse Fill='#64ECC3' Stroke='#B8F7E6' StrokeThickness='1'/>
                        </ControlTemplate>
                      </Thumb.Template>
                    </Thumb>
                  </Track.Thumb>
                  <Track.IncreaseRepeatButton>
                    <RepeatButton Template='{StaticResource Segment}' Background='#41454E' Focusable='False'
                                  Command='{x:Static Slider.IncreaseLarge}'/>
                  </Track.IncreaseRepeatButton>
                </Track>
              </Grid>
            </ControlTemplate>");

        readonly Action<Preferences> preview;
        readonly Button[] layouts = new Button[3], themes = new Button[Preferences.Themes.Length + 1], chips = new Button[5];
        readonly TextBox[] values = new TextBox[5];
        readonly Slider opacity = new Slider { Maximum = 100, TickFrequency = 1, IsSnapToTickEnabled = true, IsMoveToPointEnabled = true };
        readonly TextBlock hint = Label("", 12, Muted), percent = Label("", 13, Accent), themeName = Label("", 12, Muted);
        readonly Button apply = MakeButton("应用");
        bool syncing;
        int[] customColors;
        public Preferences Result { get; private set; }

        public Appearance(Preferences initial, Action<Preferences> preview)
        {
            Result = initial.Copy();
            this.preview = preview;
            Title = "CLIP Monitor · 外观设置";
            WindowStartupLocation = WindowStartupLocation.CenterOwner;
            WindowStyle = WindowStyle.None;
            AllowsTransparency = true;
            Background = Brushes.Transparent;
            Topmost = true;
            ShowInTaskbar = false;
            ResizeMode = ResizeMode.CanResizeWithGrip;
            FontFamily = new FontFamily("Microsoft YaHei UI");
            FontSize = 13;
            Foreground = Ink;
            UseLayoutRounding = true;
            TextOptions.SetTextFormattingMode(this, TextFormattingMode.Display);
            MinWidth = 404; MinHeight = 310;
            Width = 494;
            Height = Math.Min(666, SystemParameters.WorkArea.Height - 16);

            var page = new DockPanel();
            Content = new Border { Child = page, CornerRadius = new CornerRadius(20), Background = Surface,
                BorderBrush = Paint("#3D4049"), BorderThickness = new Thickness(1) };
            var head = new DockPanel { Background = Brushes.Transparent, Margin = new Thickness(23, 14, 16, 12) };
            var close = MakeButton("×");
            close.FontSize = 20;
            close.Width = close.Height = 30;
            close.ToolTip = "取消并关闭";
            AutomationProperties.SetName(close, "取消并关闭");
            close.Click += delegate { Close(); };
            Add(head, close, Dock.Right);
            head.Children.Add(Label("外观设置", 19, Ink, true));
            head.MouseLeftButtonDown += delegate(object sender, MouseButtonEventArgs e) {
                if (e.LeftButton == MouseButtonState.Pressed && !close.IsMouseOver) DragMove();
            };
            Add(page, head, Dock.Top);
            Add(page, Footer(), Dock.Bottom);

            var body = new StackPanel { Margin = new Thickness(20, 0, 20, 14) };
            page.Children.Add(new ScrollViewer { Content = body, VerticalScrollBarVisibility = ScrollBarVisibility.Auto,
                HorizontalScrollBarVisibility = ScrollBarVisibility.Disabled });
            body.Children.Add(Heading("面板布局", Label("实时预览", 12, Muted)));
            var variants = new UniformGrid { Columns = 3 };
            for (int i = 0; i < layouts.Length; i++)
            {
                int n = i;
                layouts[i] = Tile(LayoutNames[i], 80);
                layouts[i].Click += delegate { Result.Layout = n; UpdateView(true); };
                variants.Children.Add(layouts[i]);
            }
            body.Children.Add(variants);
            body.Children.Add(Heading("主题预设", themeName));
            var presets = new UniformGrid { Columns = 4 };
            for (int i = 0; i < themes.Length; i++)
            {
                int n = i;
                bool custom = i == Preferences.Themes.Length;
                string name = custom ? "自定义" : Preferences.Themes[i][0];
                themes[i] = Tile(name, 57);
                themes[i].Click += delegate {
                    if (custom) { values[0].Focus(); values[0].SelectAll(); }
                    else Choose(n);
                };
                if (!custom) themes[i].Content = Palette(Preferences.Themes[i], 1, name);
                presets.Children.Add(themes[i]);
            }
            body.Children.Add(presets);
            body.Children.Add(Heading("自定义颜色", Label("点击色块或输入 HEX 色值", 12, Muted)));
            var top = new UniformGrid { Columns = 3 };
            var bottom = new UniformGrid { Columns = 2 };
            for (int i = 0; i < Parts.Length; i++) (i < 3 ? top : bottom).Children.Add(ColorField(i));
            body.Children.Add(top);
            body.Children.Add(bottom);
            body.Children.Add(Heading("背景透明度", percent));
            var range = new DockPanel { Margin = new Thickness(4, 0, 4, 0) };
            Add(range, Label("实色", 12, Muted), Dock.Left);
            Add(range, Label("透明", 12, Muted), Dock.Right);
            opacity.Template = SliderFace;
            opacity.Margin = new Thickness(12, 0, 12, 0);
            opacity.VerticalAlignment = VerticalAlignment.Center;
            AutomationProperties.SetName(opacity, "背景透明度");
            opacity.ValueChanged += delegate {
                if (syncing) return;
                Result.Transparency = (int)Math.Round(opacity.Value);
                UpdateHint();
                this.preview(Result.Copy());
            };
            range.Children.Add(opacity);
            body.Children.Add(range);
            hint.Margin = new Thickness(4, 7, 4, 0);
            hint.TextWrapping = TextWrapping.Wrap;
            body.Children.Add(hint);
            SyncFields();
            UpdateView(false);
        }

        UIElement Footer()
        {
            var row = new DockPanel { LastChildFill = false };
            var restore = MakeButton("恢复默认");
            restore.Background = restore.BorderBrush = Brushes.Transparent;
            restore.Foreground = Muted;
            restore.Width = 76;
            restore.Click += delegate { Result.Layout = 0; Result.Transparency = 0; Choose(0); };
            Add(row, restore, Dock.Left);
            apply.IsDefault = true;
            apply.Background = apply.BorderBrush = Accent;
            apply.Foreground = Surface;
            apply.FontWeight = FontWeights.SemiBold;
            apply.Click += delegate { DialogResult = true; };
            Add(row, apply, Dock.Right);
            var cancel = MakeButton("取消");
            cancel.IsCancel = true;
            cancel.Margin = new Thickness(0, 0, 9, 0);
            Add(row, cancel, Dock.Right);
            return new Border { Child = row, BorderBrush = Edge, BorderThickness = new Thickness(0, 1, 0, 0),
                Padding = new Thickness(16, 13, 24, 15) };
        }

        UIElement ColorField(int index)
        {
            var row = new DockPanel();
            var chip = chips[index] = MakeButton(null);
            chip.Width = chip.Height = 29;
            chip.Margin = new Thickness(0, 0, 7, 0);
            chip.ToolTip = "选择" + Parts[index] + "颜色";
            AutomationProperties.SetName(chip, (string)chip.ToolTip);
            chip.Click += delegate { Pick(index); };
            Add(row, chip, Dock.Left);
            var entry = new StackPanel();
            entry.Children.Add(Label(Parts[index], 12, Ink));
            var field = values[index] = new TextBox {
                Background = Field, Foreground = Muted, CaretBrush = Accent, BorderThickness = new Thickness(0),
                FontFamily = new FontFamily("Consolas"), FontSize = 13, MaxLength = 7,
                CharacterCasing = CharacterCasing.Upper, Padding = new Thickness(0, 2, 0, 0), ToolTip = "#RRGGBB"
            };
            AutomationProperties.SetName(field, Parts[index] + " HEX 色值");
            field.GotKeyboardFocus += delegate { field.SelectAll(); };
            field.PreviewMouseLeftButtonDown += delegate(object s, MouseButtonEventArgs e) {
                if (!field.IsKeyboardFocusWithin) { field.Focus(); e.Handled = true; }
            };
            field.TextChanged += delegate {
                if (syncing) return;
                bool valid = IsHex(field.Text);
                if (valid) Result.Colors[index] = "#" + field.Text.TrimStart('#').ToUpperInvariant();
                UpdateView(valid);
            };
            field.LostKeyboardFocus += delegate {
                if (IsHex(field.Text)) SetHex(index);
            };
            entry.Children.Add(field);
            row.Children.Add(entry);
            return new Border { Child = row, Background = Field, CornerRadius = new CornerRadius(10),
                Padding = new Thickness(9, 7, 5, 7), Margin = new Thickness(3) };
        }

        sealed class DialogOwner : Forms.IWin32Window
        {
            public IntPtr Handle { get; private set; }
            internal DialogOwner(Window window) { Handle = new WindowInteropHelper(window).Handle; }
        }

        void Pick(int index)
        {
            var c = Parse(Result.Colors[index]);
            using (var dialog = new Forms.ColorDialog { FullOpen = true, AnyColor = true,
                Color = System.Drawing.Color.FromArgb(c.R, c.G, c.B) })
            {
                if (customColors != null) dialog.CustomColors = customColors;
                if (dialog.ShowDialog(new DialogOwner(this)) != Forms.DialogResult.OK) return;
                customColors = dialog.CustomColors;
                Result.Colors[index] = "#" + (dialog.Color.ToArgb() & 0xffffff).ToString("X6");
            }
            SetHex(index);
            UpdateView(true);
        }

        void Choose(int n)
        {
            Array.Copy(Preferences.Themes[n], 1, Result.Colors, 0, 5);
            SyncFields();
            UpdateView(true);
        }

        void SetHex(int i)
        {
            syncing = true;
            values[i].Text = Result.Colors[i].ToUpperInvariant();
            syncing = false;
        }

        void SyncFields()
        {
            for (int i = 0; i < values.Length; i++) SetHex(i);
            syncing = true;
            opacity.Value = Result.Transparency;
            syncing = false;
        }

        void UpdateView(bool notify)
        {
            var colors = Result.Colors;
            int selected = Preferences.Themes.Length;
            for (int i = 0; i < Preferences.Themes.Length; i++)
            {
                bool same = true;
                for (int j = 0; j < colors.Length; j++)
                    same &= String.Equals(colors[j], Preferences.Themes[i][j + 1], StringComparison.OrdinalIgnoreCase);
                if (same) selected = i;
            }
            for (int i = 0; i < layouts.Length; i++)
            {
                Highlight(layouts[i], i == Result.Layout);
                layouts[i].Content = LayoutIcon(i, colors);
            }
            themes[themes.Length - 1].Content = Palette(colors, 0, "自定义");
            for (int i = 0; i < themes.Length; i++) Highlight(themes[i], selected == i);
            themeName.Text = selected == Preferences.Themes.Length ? "自定义" : Preferences.Themes[selected][0];
            for (int i = 0; i < colors.Length; i++) chips[i].Background = Paint(colors[i]);
            UpdateHint();
            if (notify) preview(Result.Copy());
        }

        void UpdateHint()
        {
            percent.Text = Result.Transparency + "%";
            bool valid = true;
            for (int i = 0; i < values.Length; i++)
            {
                bool ok = IsHex(values[i].Text);
                values[i].Foreground = ok ? Muted : Warning;
                valid &= ok;
            }
            apply.IsEnabled = valid;
            hint.Foreground = Warning;
            if (!valid) hint.Text = "请输入 6 位十六进制色值，例如 #64ECC3。";
            else if (LowContrast(Result.Colors)) hint.Text = "部分颜色与背景对比度较低，可能不易辨认。";
            else if (Result.Transparency > 50) hint.Text = "背景较透明，请检查桌面上的文字是否清晰。";
            else { hint.Text = "透明度只影响背景，文字与图标保持清晰。"; hint.Foreground = Muted; }
        }

        static double Luminance(string color)
        {
            var c = Parse(color);
            Func<double, double> linear = v => v <= .04045 ? v / 12.92 : Math.Pow((v + .055) / 1.055, 2.4);
            return .2126 * linear(c.R / 255d) + .7152 * linear(c.G / 255d) + .0722 * linear(c.B / 255d);
        }

        static bool LowContrast(string[] colors)
        {
            double bg = Luminance(colors[4]) + .05;
            for (int i = 0; i < 4; i++)
            {
                double fg = Luminance(colors[i]) + .05;
                if (Math.Max(fg, bg) / Math.Min(fg, bg) < (i == 3 ? 4.5 : 3)) return true;
            }
            return false;
        }

        static bool IsHex(string text) { return Regex.IsMatch(text, @"\A#?[0-9A-Fa-f]{6}\z"); }
        static Color Parse(string code) { return (Color)ColorConverter.ConvertFromString(code); }
        static Brush Paint(string code)
        {
            var brush = new SolidColorBrush(Parse(code));
            brush.Freeze();
            return brush;
        }

        static void Add(DockPanel row, UIElement item, Dock side)
        {
            DockPanel.SetDock(item, side);
            row.Children.Add(item);
        }

        static TextBlock Label(string text, double size, Brush color, bool bold = false)
        {
            return new TextBlock { Text = text, FontSize = size, Foreground = color, VerticalAlignment = VerticalAlignment.Center,
                FontWeight = bold ? FontWeights.SemiBold : FontWeights.Normal };
        }

        static UIElement Heading(string title, TextBlock extra)
        {
            var h = new DockPanel { Margin = new Thickness(4, 13, 4, 6) };
            Add(h, extra, Dock.Right);
            h.Children.Add(Label(title, 14, Ink, true));
            return h;
        }

        static Button MakeButton(string name)
        {
            return new Button { Content = name, Background = Field, Foreground = Ink, BorderBrush = Edge,
                Padding = new Thickness(0), Template = ButtonFace, Height = 35, Width = 82, Cursor = Cursors.Hand };
        }

        static Button Tile(string name, int height)
        {
            var b = MakeButton(name);
            b.Width = double.NaN;
            b.Height = height;
            b.Margin = new Thickness(3);
            AutomationProperties.SetName(b, name);
            return b;
        }

        static void Highlight(Button b, bool active)
        {
            b.BorderBrush = active ? Accent : Edge;
            b.Background = active ? Paint("#19302D") : Field;
            b.Foreground = active ? Accent : Muted;
        }

        static StackPanel Caption(UIElement art, string name)
        {
            var s = new StackPanel();
            s.Children.Add(art);
            s.Children.Add(new TextBlock { Text = name, FontSize = 12, TextAlignment = TextAlignment.Center,
                Margin = new Thickness(0, 3, 0, 0) });
            return s;
        }

        static UIElement Palette(string[] colors, int offset, string name)
        {
            var dots = new StackPanel { Orientation = Orientation.Horizontal, HorizontalAlignment = HorizontalAlignment.Center };
            for (int i = 0; i < 4; i++) dots.Children.Add(new Border { Background = Paint(colors[i + offset]),
                Width = 9, Height = 9, Margin = new Thickness(2), CornerRadius = new CornerRadius(5) });
            return Caption(new Border { Child = dots, Background = Paint(colors[4 + offset]),
                Width = 66, Height = 22, CornerRadius = new CornerRadius(7) }, name);
        }

        static UIElement LayoutIcon(int kind, string[] colors)
        {
            var drawing = new DrawingGroup();
            using (var dc = drawing.Open())
            {
                dc.DrawRectangle(Brushes.Transparent, null, new Rect(0, 0, 78, 46));
                dc.DrawRoundedRectangle(Paint(colors[4]), new Pen(Edge, 1),
                    kind == 2 ? new Rect(2, 7, 74, 32) : new Rect(20, 1, 38, 44), 7, 7);
                Action<int, int, int, int> bar = (x, y, width, index) =>
                    dc.DrawRoundedRectangle(Paint(colors[index]), null, new Rect(x, y, width, index == 3 ? 3 : 2), 1, 1);
                if (kind == 2)
                {
                    bar(9, 14, 19, 3); bar(9, 23, 23, 0); bar(9, 29, 16, 1);
                    for (int y = 15; y <= 29; y += 7) { bar(43, y, 10, 2); bar(62, y, 7, 2); }
                }
                else
                {
                    if (kind == 0) { bar(26, 8, 25, 0); bar(26, 15, 17, 1); }
                    else
                    {
                        dc.DrawGeometry(null, new Pen(Paint(colors[0]), 2), Geometry.Parse("M34,6 A7,7 0 1 1 27,13"));
                        dc.DrawGeometry(null, new Pen(Paint(colors[1]), 2), Geometry.Parse("M34,9 A4,4 0 1 1 31,16"));
                        bar(45, 9, 7, 0); bar(45, 15, 5, 1);
                    }
                    bar(26, 24, 17, 3);
                    if (kind == 0) { bar(26, 32, 10, 2); bar(26, 37, 10, 2); bar(46, 32, 6, 2); bar(46, 37, 6, 2); }
                    else for (int x = 26; x <= 46; x += 10) bar(x, 35, 6, 2);
                }
            }
            drawing.Freeze();
            return Caption(new Image { Source = new DrawingImage(drawing), Width = 78, Height = 46 }, LayoutNames[kind]);
        }
    }
}
