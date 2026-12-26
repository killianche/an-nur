import UIKit
import Capacitor
import MediaPlayer
import AVFoundation
import CoreLocation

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
        bridge?.registerPluginInstance(QiblaCompassPlugin())
        bridge?.registerPluginInstance(AppIconsPlugin())
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        webView?.scrollView.showsVerticalScrollIndicator = false
        webView?.scrollView.showsHorizontalScrollIndicator = false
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

/// Для записей без разметки системные кнопки перематывают по 10 секунд.
/// Звук воспроизводит WebKit. На паузе страхуем системную команду Play.
@objc(AyahControlsPlugin)
public class AyahControlsPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "AyahControlsPlugin"
    public let jsName = "AyahControls"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "configure", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "holdPause", returnType: CAPPluginReturnPromise)
    ]

    private var playTarget: Any?
    private var pauseID: String?

    @objc public func holdPause(_ call: CAPPluginCall) {
        let title = call.getString("title")
        let artist = call.getString("artist") ?? ""
        let position = call.getDouble("position") ?? 0
        let duration = call.getDouble("duration") ?? 0
        DispatchQueue.main.async {
            defer { call.resolve() }
            guard let title = title else {
                self.releasePause()
                return
            }
            let command = MPRemoteCommandCenter.shared().playCommand
            if self.playTarget == nil {
                let id = UUID().uuidString
                self.pauseID = id
                self.playTarget = command.addTarget { [weak self] _ in
                    guard let self = self else { return .commandFailed }
                    DispatchQueue.main.async {
                        guard self.pauseID == id else { return }
                        // Активируем звук только по явной команде пользователя.
                        let session = AVAudioSession.sharedInstance()
                        try? session.setCategory(.playback, mode: .default)
                        try? session.setActive(true)
                        self.bridge?.triggerWindowJSEvent(eventName: "anNurResume")
                    }
                    return .success
                }
            }
            command.isEnabled = true
            var info: [String: Any] = [
                MPMediaItemPropertyTitle: title, MPMediaItemPropertyArtist: artist,
                MPNowPlayingInfoPropertyPlaybackRate: 0.0,
                MPNowPlayingInfoPropertyElapsedPlaybackTime: position,
                MPNowPlayingInfoPropertyExternalContentIdentifier: self.pauseID ?? ""
            ]
            if duration > 0 { info[MPMediaItemPropertyPlaybackDuration] = duration }
            MPNowPlayingInfoCenter.default().nowPlayingInfo = info
        }
    }

    private func releasePause() {
        guard let target = playTarget, let id = pauseID else { return }
        MPRemoteCommandCenter.shared().playCommand.removeTarget(target)
        playTarget = nil
        pauseID = nil
        // Не стираем уже обновлённую WebKit карточку звучащей записи.
        let center = MPNowPlayingInfoCenter.default()
        if center.nowPlayingInfo?[MPNowPlayingInfoPropertyExternalContentIdentifier] as? String == id {
            center.nowPlayingInfo = nil
        }
    }

    private var targets: [(MPRemoteCommand, Any)] = []
    private var previousStates: [(MPRemoteCommand, Bool)] = []
    private var byTime = false
    private var savedIntervals: [(MPSkipIntervalCommand, [NSNumber])] = []
    private var backgroundObserver: NSObjectProtocol?

    @objc public func configure(_ call: CAPPluginCall) {
        let active = call.getBool("active") ?? false
        let byTime = call.getBool("byTime") ?? false
        DispatchQueue.main.async {
            if active {
                if self.byTime != byTime { self.reset() }
                self.byTime = byTime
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
            if byTime {
                savedIntervals = [center.skipBackwardCommand, center.skipForwardCommand].map {
                    ($0, $0.preferredIntervals)
                }
                bind(center.skipBackwardCommand, event: "anNurPreviousAyah")
                bind(center.skipForwardCommand, event: "anNurNextAyah")
            } else {
                bind(center.previousTrackCommand, event: "anNurPreviousAyah")
                bind(center.nextTrackCommand, event: "anNurNextAyah")
            }
            // При блокировке WebKit может обновить системные команды.
            backgroundObserver = NotificationCenter.default.addObserver(
                forName: UIApplication.didEnterBackgroundNotification, object: nil, queue: .main
            ) { [weak self] _ in
                guard let self = self, !self.targets.isEmpty else { return }
                self.enable()
            }
        }
        if byTime {
            center.skipBackwardCommand.preferredIntervals = [10]
            center.skipForwardCommand.preferredIntervals = [10]
        }
        center.skipBackwardCommand.isEnabled = byTime
        center.skipForwardCommand.isEnabled = byTime
        center.previousTrackCommand.isEnabled = !byTime
        center.nextTrackCommand.isEnabled = !byTime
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
        for (command, intervals) in savedIntervals { command.preferredIntervals = intervals }
        savedIntervals.removeAll()
        targets.removeAll()
        previousStates.removeAll()
    }

    deinit { releasePause(); reset() }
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

    // iOS uses nil when restoring the primary icon. Keep the artwork names
    // stable so previously selected alternatives still refer to the same art.
    private let primaryIcon = "Velvet"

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
                "primary": self.primaryIcon,
                "selected": app.alternateIconName ?? self.primaryIcon
            ])
        }
    }

    @objc public func select(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            let app = UIApplication.shared
            guard app.supportsAlternateIcons, let name = call.getString("name"),
                  name == self.primaryIcon || self.alternatives().contains(name) else {
                call.reject("Icon unavailable")
                return
            }
            let alternate = name == self.primaryIcon ? nil : name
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

/// Только пока открыт компас. Для истинного севера нужны и координаты, и курс.
@objc(QiblaCompassPlugin)
public class QiblaCompassPlugin: CAPPlugin, CAPBridgedPlugin, CLLocationManagerDelegate {
    public let identifier = "QiblaCompassPlugin"
    public let jsName = "QiblaCompass"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "start", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise)
    ]
    private var manager: CLLocationManager?

    @objc public func start(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.shutdown()
            let m = CLLocationManager()
            self.manager = m
            m.delegate = self
            m.desiredAccuracy = kCLLocationAccuracyBest
            m.distanceFilter = 10
            m.headingFilter = 1
            m.headingOrientation = .portrait
            self.locationManagerDidChangeAuthorization(m)
            call.resolve()
        }
    }

    public func locationManagerDidChangeAuthorization(_ m: CLLocationManager) {
        guard m === manager else { return }
        switch m.authorizationStatus {
        case .notDetermined: m.requestWhenInUseAuthorization()
        case .authorizedAlways, .authorizedWhenInUse:
            m.startUpdatingLocation()
            if CLLocationManager.headingAvailable() { m.startUpdatingHeading() }
            else { notifyListeners("reading", data: ["error": "compass"]) }
        default:
            m.stopUpdatingLocation()
            m.stopUpdatingHeading()
            notifyListeners("reading", data: ["error": "denied"])
        }
    }

    public func locationManager(_ m: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        guard m === manager, let p = locations.last, p.horizontalAccuracy >= 0,
              abs(p.timestamp.timeIntervalSinceNow) < 60 else { return }
        notifyListeners("reading", data: ["lat": p.coordinate.latitude, "lon": p.coordinate.longitude,
                                          "radius": p.horizontalAccuracy])
    }

    public func locationManager(_ m: CLLocationManager, didUpdateHeading h: CLHeading) {
        guard m === manager else { return }
        notifyListeners("reading", data: ["heading": h.trueHeading, "accuracy": h.headingAccuracy])
    }

    public func locationManager(_ m: CLLocationManager, didFailWithError error: Error) {
        guard m === manager else { return }
        let code = (error as? CLError)?.code
        if code == .locationUnknown { return }
        notifyListeners("reading", data: ["error": code == .denied ? "denied" : "unavailable"])
    }

    private func shutdown() {
        manager?.delegate = nil
        manager?.stopUpdatingLocation()
        manager?.stopUpdatingHeading()
        manager = nil
    }

    @objc public func stop(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.shutdown()
            call.resolve()
        }
    }
}
