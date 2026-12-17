import UIKit
import Capacitor
import MediaPlayer

/// Подкласс моста Capacitor для нативной настройки WKWebView.
///
/// Проблема, которую он решает. Если оттянуть страницу у верхнего края,
/// WebKit сдвигает вместе с содержимым и элементы `position: fixed` —
/// верхняя панель уезжает вниз, а над ней открывается пустая полоса.
/// В вебе это лечится `overscroll-behavior: none`, но в WKWebView жест
/// перехватывает нативный `UIScrollView` раньше, чем он доходит до
/// страницы, и CSS до него не достаёт. Проверено на устройстве: одного
/// CSS оказалось мало.
///
/// Прокрутку саму по себе не трогаем — выключается только пружина на
/// границах документа.
///
/// Класс используется и в `Base.lproj/Main.storyboard`, и напрямую из
/// `SceneDelegate`. Если когда-нибудь `npx cap add ios` переигрывается с
/// нуля, обе нативные правки нужно будет повторить.
class MainViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        super.capacitorDidLoad()
        bridge?.registerPluginInstance(AyahControlsPlugin())
        bridge?.registerPluginInstance(AppIconsPlugin())
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        webView?.scrollView.bounces = false
        webView?.scrollView.alwaysBounceVertical = false
        webView?.scrollView.alwaysBounceHorizontal = false
        // Масштабирование страницы жестами тоже ни к чему: размер текста
        // меняется настройками чтения. Meta viewport это уже запрещает,
        // здесь — страховка на уровне вьюшки.
        webView?.scrollView.bouncesZoom = false
        webView?.scrollView.maximumZoomScale = 1.0
        webView?.scrollView.minimumZoomScale = 1.0

        // Убираем системную полосу над клавиатурой с кнопками перехода
        // между полями и галочкой «Готово». Саму клавиатуру, подсказки и
        // работу поля поиска это не меняет.
        disableKeyboardShortcutBar()
        DispatchQueue.main.async { [weak self] in
            self?.disableKeyboardShortcutBar()
        }
    }

    private func disableKeyboardShortcutBar() {
        inputAssistantItem.leadingBarButtonGroups = []
        inputAssistantItem.trailingBarButtonGroups = []
        webView?.inputAssistantItem.leadingBarButtonGroups = []
        webView?.inputAssistantItem.trailingBarButtonGroups = []
    }
}

/// Пока звучит Коран, боковые кнопки системного плеера листают аяты.
/// Воспроизведением, паузой и ползунком по-прежнему управляет WebKit.
@objc(AyahControlsPlugin)
public class AyahControlsPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "AyahControlsPlugin"
    public let jsName = "AyahControls"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "configure", returnType: CAPPluginReturnPromise)
    ]

    private var targets: [(MPRemoteCommand, Any)] = []
    private var previousStates: [(MPRemoteCommand, Bool)] = []
    private var backgroundObserver: NSObjectProtocol?

    @objc public func configure(_ call: CAPPluginCall) {
        let active = call.getBool("active") ?? false
        DispatchQueue.main.async {
            if active {
                self.enable()
            } else {
                self.reset()
            }
            call.resolve()
        }
    }

    private func enable() {
        let center = MPRemoteCommandCenter.shared()
        if targets.isEmpty {
            let commands: [MPRemoteCommand] = [
                center.skipBackwardCommand, center.skipForwardCommand,
                center.previousTrackCommand, center.nextTrackCommand
            ]
            previousStates = commands.map { ($0, $0.isEnabled) }
            bind(center.previousTrackCommand, event: "anNurPreviousAyah")
            bind(center.nextTrackCommand, event: "anNurNextAyah")
            // При блокировке WebKit может обновить системные команды.
            backgroundObserver = NotificationCenter.default.addObserver(
                forName: UIApplication.didEnterBackgroundNotification, object: nil, queue: .main
            ) { [weak self] _ in
                guard let self = self, !self.targets.isEmpty else { return }
                self.enable()
            }
        }
        center.skipBackwardCommand.isEnabled = false
        center.skipForwardCommand.isEnabled = false
        center.previousTrackCommand.isEnabled = true
        center.nextTrackCommand.isEnabled = true
    }

    private func bind(_ command: MPRemoteCommand, event: String) {
        let target = command.addTarget { [weak self] _ in
            guard let self = self else { return .commandFailed }
            DispatchQueue.main.async {
                self.bridge?.triggerWindowJSEvent(eventName: event)
            }
            return .success
        }
        targets.append((command, target))
    }

    private func reset() {
        if let observer = backgroundObserver {
            NotificationCenter.default.removeObserver(observer)
            backgroundObserver = nil
        }
        for (command, target) in targets { command.removeTarget(target) }
        for (command, enabled) in previousStates { command.isEnabled = enabled }
        targets.removeAll()
        previousStates.removeAll()
    }

    deinit { reset() }
}

/// Список разрешённых иконок берём из скомпилированного каталога Xcode.
@objc(AppIconsPlugin)
public class AppIconsPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "AppIconsPlugin"
    public let jsName = "AppIcons"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "list", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "select", returnType: CAPPluginReturnPromise)
    ]

    private func alternatives() -> [String] {
        let info = Bundle.main.infoDictionary
        let icons = (UIDevice.current.userInterfaceIdiom == .pad ? info?["CFBundleIcons~ipad"] : nil)
            ?? info?["CFBundleIcons"]
        let names = (icons as? [String: Any])?["CFBundleAlternateIcons"] as? [String: Any]
        return names?.keys.sorted() ?? []
    }

    @objc public func list(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            let app = UIApplication.shared
            call.resolve([
                "names": app.supportsAlternateIcons ? self.alternatives() : [],
                "selected": app.alternateIconName ?? "AppIcon"
            ])
        }
    }

    @objc public func select(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            let app = UIApplication.shared
            guard app.supportsAlternateIcons, let name = call.getString("name"),
                  name == "AppIcon" || self.alternatives().contains(name) else {
                call.reject("Icon unavailable")
                return
            }
            let alternate = name == "AppIcon" ? nil : name
            if app.alternateIconName == alternate {
                call.resolve()
                return
            }
            app.setAlternateIconName(alternate) { error in
                if let error = error {
                    call.reject(error.localizedDescription)
                } else {
                    call.resolve()
                }
            }
        }
    }
}
