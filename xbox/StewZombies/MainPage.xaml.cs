using System;
using System.IO;
using Microsoft.Web.WebView2.Core;
using Windows.ApplicationModel;
using Windows.Storage;
using Windows.UI.Xaml;
using Windows.UI.Xaml.Controls;

namespace StewZombies
{
    // Hosts the web game from the package's web/ folder (staged by
    // tools/xbox/stage-web.mjs) in Edge WebView2.
    public sealed partial class MainPage : Page
    {
        // The game is served from https://<Host>/ out of the package. Careers,
        // settings and unlocks live in localStorage under this origin, so never
        // change it once players have saves.
        const string Host = "stewzombies.example";

        public MainPage()
        {
            InitializeComponent();
            Loaded += OnLoaded;
        }

        async void OnLoaded(object sender, RoutedEventArgs e)
        {
            try
            {
                // There's no mouse to "click for sound" on Xbox, so let audio start on its own.
                Environment.SetEnvironmentVariable("WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS",
                    "--autoplay-policy=no-user-gesture-required");
                await Web.EnsureCoreWebView2Async();
                var core = Web.CoreWebView2;

                var webDir = Path.Combine(Package.Current.InstalledLocation.Path, "web");
                core.SetVirtualHostNameToFolderMapping(Host, webDir, CoreWebView2HostResourceAccessKind.Allow);

                var s = core.Settings;
                s.AreDefaultContextMenusEnabled = false;
                s.IsZoomControlEnabled = false;
                s.IsStatusBarEnabled = false;
                s.IsPinchZoomEnabled = false;
                s.IsSwipeNavigationEnabled = false;
#if !DEBUG
                s.AreDevToolsEnabled = false;
                s.AreBrowserAcceleratorKeysEnabled = false;
#endif

                var shim = await StorageFile.GetFileFromApplicationUriAsync(new Uri("ms-appx:///xbox-shim.js"));
                await core.AddScriptToExecuteOnDocumentCreatedAsync(await FileIO.ReadTextAsync(shim));

                // Stay inside the game: no pop-ups, no navigating the top page away.
                core.NewWindowRequested += (o, a) => a.Handled = true;
                core.NavigationStarting += (o, a) =>
                {
                    if (!a.Uri.StartsWith("https://" + Host + "/", StringComparison.OrdinalIgnoreCase)) a.Cancel = true;
                };
                // If the browser process dies (out of memory etc.), reload rather than sit on a blank screen.
                core.ProcessFailed += (o, a) => { try { core.Reload(); } catch { } };

                core.Navigate("https://" + Host + "/index.html?platform=xbox");
                Web.Focus(FocusState.Programmatic);
            }
            catch (Exception ex)
            {
                Status.Text = "Stew Zombies couldn't start its web view.\n\n" + ex.Message;
            }
        }
    }
}
