/**
 * Статический preflight App Store-релиза.
 *
 * Не заменяет подпись и проверку App Store Connect: он ловит локальные
 * расхождения, из-за которых архив заведомо нельзя отправлять — неверный
 * Bundle ID, версия, пропущенный privacy manifest, прозрачная иконка,
 * старые ссылки PWA и несинхронная production-сборка.
 *
 * Работает на любой системе, не только на macOS. Раньше звал `plutil` и
 * `sips`, и из-за этого гард запускался ровно в одном месте на свете — на
 * Mac владельца, за минуту до архива. Всё, что он ловит, дешевле поймать
 * заранее: на сервере, в рабочей среде, в CI. Разбор plist и заголовков
 * изображений вынесен в scripts/lib/apple-assets.mjs.
 */
import { existsSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { plistValue, imageInfo } from './lib/apple-assets.mjs';

const root = process.cwd();
const checks = [];

function add(name, pass, detail = '') {
  checks.push({ name, pass, detail });
}

function text(path) {
  return readFileSync(join(root, path), 'utf8');
}

function sha(path) {
  return createHash('sha256').update(readFileSync(join(root, path))).digest('hex');
}

function bytes(path) {
  return readFileSync(join(root, path));
}

/** Размеры и альфа изображения. null — файла нет либо формат не распознан. */
function picture(path) {
  if (!existsSync(join(root, path))) return null;
  return imageInfo(bytes(path));
}

const infoPlist = text('ios/App/App/Info.plist');
const info = {
  CFBundleDevelopmentRegion: plistValue(infoPlist, 'CFBundleDevelopmentRegion'),
  NSLocationWhenInUseUsageDescription: plistValue(infoPlist, 'NSLocationWhenInUseUsageDescription'),
  UIBackgroundModes: plistValue(infoPlist, 'UIBackgroundModes'),
  ITSAppUsesNonExemptEncryption: plistValue(infoPlist, 'ITSAppUsesNonExemptEncryption'),
};
const pkg = JSON.parse(text('package.json'));
const project = text('ios/App/App.xcodeproj/project.pbxproj');
const privacy = text('ios/App/App/PrivacyInfo.xcprivacy');
const manifest = JSON.parse(text('public/manifest.webmanifest'));

add('Bundle ID', /PRODUCT_BUNDLE_IDENTIFIER = ru\.annur\.quran;/.test(project));
// Версию и номер сборки держим в package.json — единственном месте, где их
// правят. Раньше ожидаемые числа были зашиты прямо здесь, и подъём версии
// ронял собственный preflight: гард сообщал не «забыли поднять», а «забыли
// поднять В ДВУХ местах».
const expectedVersion = pkg.version.replace(/\.0$/, '');
const expectedBuild = String(pkg.iosBuild);
add(
  `Версия ${expectedVersion}`,
  new RegExp(`MARKETING_VERSION = ${expectedVersion.replace(/\./g, '\\.')};`).test(project),
);
add(
  `Build ${expectedBuild}`,
  new RegExp(`CURRENT_PROJECT_VERSION = ${expectedBuild};`).test(project),
);
add('Русская локализация', info.CFBundleDevelopmentRegion === 'ru');
add('Описание геолокации', typeof info.NSLocationWhenInUseUsageDescription === 'string');
add('Фоновое аудио', info.UIBackgroundModes?.includes('audio') === true);
add('Export compliance', info.ITSAppUsesNonExemptEncryption === false);
add('Privacy manifest', privacy.includes('<key>NSPrivacyTracking</key>'));
add('Privacy manifest без сбора', /<key>NSPrivacyCollectedDataTypes<\/key>\s*<array\/>/.test(privacy));
add('App Store export options', existsSync(join(root, 'ios/ExportOptions-AppStore.plist')));

for (const size of [16, 32, 48, 72, 96, 128, 180, 192, 256, 512]) {
  add(`Web icon ${size}`, existsSync(join(root, `public/icons/icon-${size}.png`)));
}
add('PWA name an-Nur', manifest.name === 'an-Nur' && manifest.short_name === 'an-Nur');
add('PWA icon paths', manifest.icons.every(icon => icon.src.endsWith('.png')));

const primary = 'Velvet';
const primaryConfigs = [...project.matchAll(/ASSETCATALOG_COMPILER_APPICON_NAME = (\w+);/g)];
add('Бархат — основная иконка iOS и профиля', primaryConfigs.length === 2 &&
  primaryConfigs.every(([, name]) => name === primary) &&
  text('ios/App/App/MainViewController.swift').includes(`private let primaryIcon = "${primary}"`));
add('Бархат — первая тема до и после загрузки React',
  text('index.html').includes("var FIRST_RUN = 'velvet'") &&
  text('src/hooks/useTheme.ts').includes("FIRST_RUN_DEFAULT: Theme = 'velvet'"));
const appIcon = picture('ios/App/App/Assets.xcassets/Velvet.appiconset/Velvet.png');
add('App Store icon 1024×1024', appIcon?.width === 1024 && appIcon?.height === 1024);
// Прозрачность в иконке App Store — отказ на загрузке, а не на ревью.
add('App Store icon без alpha', appIcon?.hasAlpha === false);

const iconNames = Object.keys(JSON.parse(text('src/lib/appIcons.json')));
const alternatives = iconNames.filter(name => name !== primary).sort().join(' ');
const configs = [...project.matchAll(/ASSETCATALOG_COMPILER_ALTERNATE_APPICON_NAMES = "([^"]+)";/g)];
add('Альтернативные иконки в Debug и Release', configs.length === 2 &&
  configs.every(([, names]) => names.split(/\s+/).sort().join(' ') === alternatives));
for (const name of iconNames) {
  const dir = `ios/App/App/Assets.xcassets/${name}.appiconset`;
  const entry = JSON.parse(text(`${dir}/Contents.json`)).images.find(
    image => image.platform === 'ios' && image.size === '1024x1024' && image.idiom === 'universal',
  );
  const image = entry && picture(`${dir}/${entry.filename}`);
  const preview = `app-icons/${name}.png`;
  const thumb = picture(`public/${preview}`);
  const synced = `ios/App/App/public/${preview}`;
  add(`Иконка ${name} и миниатюра в профиле`,
    image?.width === 1024 && image.height === 1024 && image.hasAlpha === false &&
    thumb?.width === 180 && thumb.height === 180 &&
    existsSync(join(root, synced)) && sha(synced) === sha(`public/${preview}`));
}

for (const nativeIndex of [
  'ios/App/App/public/index.html',
]) {
  const pass = existsSync(join(root, 'dist/index.html'))
    && existsSync(join(root, nativeIndex))
    && sha('dist/index.html') === sha(nativeIndex);
  add(`Синхронизация ${nativeIndex}`, pass);
}

// In production the CSS optimizer can turn an unnamed animation shorthand
// into "none". Checking source CSS would miss zero-duration navigation.
const html = existsSync('dist/index.html') ? text('dist/index.html') : '';
const css = [...html.matchAll(/href="\/?(assets\/[\w.-]+\.css)"/g)]
  .map(([, file]) => existsSync(join(root, 'dist', file)) ? text('dist/' + file) : '').join('\n');
for (const direction of ['push', 'pop']) {
  const animated = ['old', 'new'].every(layer => {
    const selector = '[data-motion=' + direction + ']::view-transition-' + layer + '(root)';
    const declaration = css.split(selector)[1]?.split('}')[0]?.match(/\banimation:\s*([^;}]+)/)?.[1];
    const duration = declaration?.match(/(?:^|\s)([\d.]+)m?s\b/);
    return duration && Number(duration[1]) > 0 && /\broute-(in|behind)\b/.test(declaration);
  });
  add('Анимация перехода в собранном CSS — ' + direction, animated);
}

for (const [folder, width, height] of [
  ['iphone-6.9', 1320, 2868],
  ['ipad-13', 2064, 2752],
]) {
  for (const name of ['01-quran', '02-surah', '03-mushaf', '04-azkar', '05-prayer']) {
    const path = `app-store/screenshots/${folder}/${name}.jpg`;
    const shot = picture(path);
    add(
      `Скриншот ${folder}/${name}`,
      shot?.width === width && shot?.height === height && shot.hasAlpha === false,
    );
  }
}

for (const check of checks) {
  console.log(`${check.pass ? '✓' : '✗'} ${check.name}${check.detail ? ` — ${check.detail}` : ''}`);
}

const failed = checks.filter(check => !check.pass);
console.log(`\n${checks.length - failed.length}/${checks.length} проверок пройдено`);
if (failed.length) process.exitCode = 1;
