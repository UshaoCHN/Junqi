using System;
using System.IO;
using System.Diagnostics;
using System.Reflection;
using System.Windows.Forms;
using System.Drawing;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

[assembly: AssemblyTitle("陆战棋")]
[assembly: AssemblyProduct("Junqi")]
[assembly: AssemblyVersion("1.1.0.0")]

internal sealed class Junqi : Form
{
    private const string Host = "junqi.example";
    private readonly WebView2 web = new WebView2();

    [STAThread]
    private static void Main()
    {
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        Application.Run(new Junqi());
    }

    private Junqi()
    {
        Text = "陆战棋";
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        StartPosition = FormStartPosition.CenterScreen;
        Rectangle area = Screen.PrimaryScreen.WorkingArea;
        Size = new Size(Math.Min(area.Width, 1160), Math.Min(area.Height, 900));
        MinimumSize = new Size(380, 540);
        web.Dock = DockStyle.Fill;
        web.DefaultBackgroundColor = Color.FromArgb(245, 247, 244);
        Controls.Add(web);
    }

    protected override async void OnShown(EventArgs e)
    {
        base.OnShown(e);
        try
        {
            string home = Application.StartupPath;
            CoreWebView2Environment.SetLoaderDllFolderPath(home);
            string data = Path.Combine(Environment.GetFolderPath(
                Environment.SpecialFolder.LocalApplicationData), "Junqi", "Profile");
            var runtime = await CoreWebView2Environment.CreateAsync(null, data);
            if (IsDisposed) return;
            await web.EnsureCoreWebView2Async(runtime);
            if (IsDisposed) return;
            CoreWebView2 core = web.CoreWebView2;
            core.SetVirtualHostNameToFolderMapping(Host, Path.Combine(home, "web"),
                CoreWebView2HostResourceAccessKind.Deny);
            core.Settings.AreDefaultContextMenusEnabled = false;
            core.Settings.IsStatusBarEnabled = false;
            core.Settings.AreDevToolsEnabled = false;
            core.NewWindowRequested += (sender, args) => args.Handled = true;
            core.NavigationStarting += (sender, args) =>
                args.Cancel = !args.Uri.StartsWith("https://" + Host + "/", StringComparison.Ordinal);
            core.Navigate("https://" + Host + "/index.html");
        }
        catch (WebView2RuntimeNotFoundException)
        {
            if (MessageBox.Show("需要 Microsoft Edge WebView2 运行时。打开微软官方下载页？",
                    Text, MessageBoxButtons.YesNo) == DialogResult.Yes)
                Process.Start("https://developer.microsoft.com/microsoft-edge/webview2/");
            Close();
        }
        catch (Exception error)
        {
            if (IsDisposed) return;
            MessageBox.Show("无法启动棋盘。请确认已解压完整文件并更新 WebView2。\n" +
                error.Message, Text);
            Close();
        }
    }
}
