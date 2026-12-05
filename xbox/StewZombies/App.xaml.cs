using Windows.ApplicationModel.Activation;
using Windows.System.Profile;
using Windows.UI.Core;
using Windows.UI.ViewManagement;
using Windows.UI.Xaml;
using Windows.UI.Xaml.Controls;

namespace StewZombies
{
    sealed partial class App : Application
    {
        public App()
        {
            InitializeComponent();
            // Xbox: don't turn the controller into a mouse cursor. The game
            // reads the controller itself through the web Gamepad API.
            RequiresPointerMode = ApplicationRequiresPointerMode.WhenRequested;
        }

        public static bool IsXbox => AnalyticsInfo.VersionInfo.DeviceFamily == "Windows.Xbox";

        protected override void OnLaunched(LaunchActivatedEventArgs e)
        {
            var view = ApplicationView.GetForCurrentView();
            // Xbox apps get a TV-safe border by default; a game draws edge to edge.
            view.SetDesiredBoundsMode(ApplicationViewBoundsMode.UseCoreWindow);
            if (!IsXbox) view.TryEnterFullScreenMode();

            if (!(Window.Current.Content is Frame root))
            {
                root = new Frame();
                Window.Current.Content = root;
            }
            if (root.Content == null) root.Navigate(typeof(MainPage), e.Arguments);

            // B is the game's button (crouch, back in menus), so it never closes the app.
            SystemNavigationManager.GetForCurrentView().BackRequested += (s, a) => a.Handled = true;
            Window.Current.Activate();
        }
    }
}
