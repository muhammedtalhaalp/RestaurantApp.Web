using System;
using System.Collections.Generic;
using System.Drawing;
using System.Linq;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace LezzetYazici
{
    // Küçük durum penceresi ve saat yanındaki simge. Yazıcı ayarları burada değil, web'deki Fiş Yazıcı sayfasındadır.
    public sealed class MainForm : Form
    {
        private static readonly Color Brand = Color.FromArgb(74, 21, 75), Muted = Color.FromArgb(110, 98, 112), Good = Color.FromArgb(15, 107, 79), Bad = Color.FromArgb(160, 85, 10);

        private readonly Settings settings;
        private readonly Worker worker;
        private readonly NotifyIcon tray;
        private readonly Label state = NewLabel(12, FontStyle.Bold), detail = NewLabel(9.5f, FontStyle.Regular), printers = NewLabel(9.5f, FontStyle.Regular), pairMessage = NewLabel(9, FontStyle.Regular);
        private readonly FlowLayoutPanel pairPanel = new FlowLayoutPanel { FlowDirection = FlowDirection.TopDown, WrapContents = false, AutoSize = true, Visible = false };
        private readonly TextBox server = new TextBox { Width = 330 }, code = new TextBox { Width = 330, CharacterCasing = CharacterCasing.Upper, MaxLength = 8 };
        private readonly Button connect = new Button { Text = "Bağla", AutoSize = true, BackColor = Brand, ForeColor = Color.White, FlatStyle = FlatStyle.Flat, Padding = new Padding(14, 4, 14, 4) };
        private readonly HashSet<string> warned = new HashSet<string>();   // sorunu bildirilmiş yazıcılar
        private bool closing, pairing, told;

        public ApplicationContext Context { get; } = new ApplicationContext();

        public MainForm(Settings settings, Worker worker, string pairServer, string pairCode, bool background)
        {
            this.settings = settings;
            this.worker = worker;

            Text = "LezzetPOS Yazıcı";
            Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
            Font = new Font("Segoe UI", 9.5f);
            BackColor = Color.White;
            ClientSize = new Size(400, 440);
            FormBorderStyle = FormBorderStyle.FixedSingle;
            MaximizeBox = false;
            StartPosition = FormStartPosition.CenterScreen;

            var head = new Label { Text = "LezzetPOS Yazıcı", Dock = DockStyle.Top, Height = 58, BackColor = Brand, ForeColor = Color.White, Font = new Font("Segoe UI", 14, FontStyle.Bold), TextAlign = ContentAlignment.MiddleLeft, Padding = new Padding(22, 0, 0, 0) };
            var body = new FlowLayoutPanel { Dock = DockStyle.Fill, FlowDirection = FlowDirection.TopDown, WrapContents = false, AutoScroll = true, Padding = new Padding(22, 18, 10, 10) };

            pairPanel.Controls.Add(new Label { Text = "Site adresi", AutoSize = true, ForeColor = Muted });
            pairPanel.Controls.Add(server);
            pairPanel.Controls.Add(new Label { Text = "Kod (Fiş Yazıcı sayfasında \"Kod göster\")", AutoSize = true, ForeColor = Muted, Margin = new Padding(3, 10, 3, 0) });
            pairPanel.Controls.Add(code);
            connect.Margin = new Padding(3, 14, 3, 6);
            pairPanel.Controls.Add(connect);
            pairMessage.ForeColor = Bad;
            pairPanel.Controls.Add(pairMessage);

            detail.ForeColor = Muted;
            printers.Margin = new Padding(3, 14, 3, 3);
            body.Controls.AddRange(new Control[] { state, detail, pairPanel, printers });
            Controls.Add(body);
            Controls.Add(head);

            state.Text = "Bağlanıyor…";
            server.Text = settings.Server ?? "";
            connect.Click += (s, e) => PairTyped();
            AcceptButton = connect;

            var menu = new ContextMenuStrip();
            menu.Items.Add("Aç", null, (s, e) => ShowWindow());
            menu.Items.Add("Çıkış", null, (s, e) =>
            {
                if (MessageBox.Show("Program kapanırsa bu bilgisayardan fiş basılmaz. Kapatılsın mı?", Text, MessageBoxButtons.YesNo, MessageBoxIcon.Question) == DialogResult.Yes) ExitProgram();
            });
            tray = new NotifyIcon { Icon = Icon, Text = Text, ContextMenuStrip = menu, Visible = true };
            tray.DoubleClick += (s, e) => ShowWindow();

            worker.Changed += s => { if (IsHandleCreated && !closing) BeginInvoke((Action)(() => Render(s))); };

            if (pairCode != null) Pair(pairServer, pairCode, true);
            if (!background) ShowWindow();
        }

        private static Label NewLabel(float size, FontStyle style)
        {
            return new Label { AutoSize = true, MaximumSize = new Size(345, 0), Font = new Font("Segoe UI", size, style) };
        }

        public void ShowWindow()
        {
            Show();
            WindowState = FormWindowState.Normal;
            Activate();
        }

        public void ExitProgram()
        {
            closing = true;
            tray.Visible = false;
            Context.ExitThread();
        }

        // Çarpı, programı kapatmaz; arka planda çalışmaya devam eder
        protected override void OnFormClosing(FormClosingEventArgs e)
        {
            if (e.CloseReason == CloseReason.UserClosing && !closing)
            {
                e.Cancel = true;
                Hide();
                if (!told) tray.ShowBalloonTip(4000, Text, "Arka planda çalışmaya devam ediyor.", ToolTipIcon.Info);
                told = true;
                return;
            }
            base.OnFormClosing(e);
            ExitProgram();   // Windows kapanıyor
        }

        private void PairTyped()
        {
            string address = PairingName.CleanServer(server.Text);
            if (address == null) { pairMessage.Text = "Site adresini kontrol edin."; return; }
            if (code.Text.Trim().Length != 8) { pairMessage.Text = "Kod 8 karakterdir."; return; }
            Pair(address, code.Text.Trim(), false);
        }

        private async void Pair(string address, string pairCode, bool fromFile)
        {
            pairing = true;
            connect.Enabled = false;
            pairMessage.Text = "Bağlanıyor…";
            server.Text = address;
            string error = await Task.Run(() => worker.Pair(address, pairCode));
            pairing = false;
            connect.Enabled = true;
            // Eski kurulum dosyası yeniden açıldıysa kod geçersizdir ama bağlantı zaten çalışıyordur
            pairMessage.Text = fromFile && settings.Token != null ? "" : error ?? "";
        }

        private void Render(Worker.State s)
        {
            if (!s.Paired)
            {
                state.Text = pairing ? "Bağlanıyor…" : "Bağlı değil";
                state.ForeColor = Brand;
                detail.Text = s.Message ?? (pairing ? "" : "Bağlamak için Fiş Yazıcı sayfasındaki adresi ve kodu yazın.");
                pairPanel.Visible = !pairing;
                printers.Text = "";
                if (s.Message != null) ShowWindow();
                return;
            }

            pairPanel.Visible = false;
            state.Text = s.Connected ? "Bağlı" : "Sunucuya bağlanamıyor";
            state.ForeColor = s.Connected ? Good : Bad;
            detail.Text = (s.Company ?? "") + (s.Message != null ? "\n" + s.Message : "")
                + (s.LastPrinted != null ? "\nSon fiş " + s.LastPrinted.Value.ToString("HH:mm") + ", bu açılışta " + s.PrintedCount + " fiş basıldı." : "");

            var rows = s.Used.Select(u =>
            {
                var p = s.Printers.FirstOrDefault(x => string.Equals(x.Name, u.name, StringComparison.OrdinalIgnoreCase));
                return new { u.label, problem = p == null ? "Bu bilgisayara bağlı değil" : p.Problem };
            }).ToList();
            printers.Text = rows.Any() ? "Yazıcılar\n" + string.Join("\n", rows.Select(r => "•  " + r.label + ": " + (r.problem ?? "Hazır")))
                : s.Printers.Any() ? "Yazıcı bulundu. Hangi fişleri basacağını web'deki Fiş Yazıcı sayfasından seçin." : "Yazıcı bekleniyor. Takıp açtığınızda kendiliğinden bulunur.";

            // Yazıcı sorunu bir kez bildirilir, düzelince yeniden bildirilebilir
            foreach (var r in rows)
            {
                if (r.problem == null) warned.Remove(r.label);
                else if (s.Connected && warned.Add(r.label)) tray.ShowBalloonTip(6000, r.label + " yazıcısı basamıyor", r.problem, ToolTipIcon.Warning);
            }
        }

        protected override void Dispose(bool disposing)
        {
            if (disposing) tray.Dispose();
            base.Dispose(disposing);
        }
    }
}
