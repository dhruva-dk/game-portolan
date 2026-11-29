import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { PAPER } from '../../../src/ui/draw/ink.ts';
import { icon } from './icon.ts';

const TEAM = process.env.PORTOLAN_TEAM ?? 'U8T9DRAA9W',
  APP = 'ios/App/App',
  PBX = 'ios/App/App.xcodeproj/project.pbxproj',
  PLIST = `${APP}/Info.plist`,
  ICONS = `${APP}/Assets.xcassets/AppIcon.appiconset`,
  LANDSCAPE = JSON.stringify([
    'UIInterfaceOrientationLandscapeLeft',
    'UIInterfaceOrientationLandscapeRight',
  ]);

const run = (cmd: string, ...args: string[]) =>
  execFileSync(cmd, args, { stdio: 'inherit' });

const patch = (text: string, find: RegExp, to: string) => {
  if (!find.test(text)) throw new Error(`${PBX} has no ${find}`);
  return text.replace(find, to);
};

const [red, green, blue] = [1, 3, 5].map(
  (i) => +(parseInt(PAPER.slice(i, i + 2), 16) / 255).toFixed(3)
);

const LAUNCH = `<?xml version="1.0" encoding="UTF-8"?>
<document type="com.apple.InterfaceBuilder3.CocoaTouch.Storyboard.XIB" version="3.0" toolsVersion="17132" targetRuntime="iOS.CocoaTouch" propertyAccessControl="none" useAutolayout="YES" launchScreen="YES" useTraitCollections="YES" useSafeAreas="YES" colorMatched="YES" initialViewController="01J-lp-oVM">
    <device id="retina4_7" orientation="portrait" appearance="light"/>
    <dependencies>
        <deployment identifier="iOS"/>
        <plugIn identifier="com.apple.InterfaceBuilder.IBCocoaTouchPlugin" version="17105"/>
        <capability name="System colors in document resources" minToolsVersion="11.0"/>
        <capability name="documents saved in the Xcode 8 format" minToolsVersion="8.0"/>
    </dependencies>
    <scenes>
        <!--View Controller-->
        <scene sceneID="EHf-IW-A2E">
            <objects>
                <viewController id="01J-lp-oVM" sceneMemberID="viewController">
                    <view key="view" userInteractionEnabled="NO" contentMode="scaleToFill" id="snD-IY-ifK">
                        <rect key="frame" x="0.0" y="0.0" width="375" height="667"/>
                        <autoresizingMask key="autoresizingMask" widthSizable="YES" heightSizable="YES"/>
                        <color key="backgroundColor" red="${red}" green="${green}" blue="${blue}" alpha="1" colorSpace="custom" customColorSpace="sRGB"/>
                    </view>
                </viewController>
                <placeholder placeholderIdentifier="IBFirstResponder" id="iYj-Kq-Ea1" userLabel="First Responder" sceneMemberID="firstResponder"/>
            </objects>
            <point key="canvasLocation" x="53" y="375"/>
        </scene>
    </scenes>
</document>
`;

const CONTENTS = {
  images: [
    {
      filename: 'AppIcon-1024.png',
      idiom: 'universal',
      platform: 'ios',
      size: '1024x1024',
    },
  ],
  info: { author: 'xcode', version: 1 },
};

if (!existsSync('ios')) run('npx', 'cap', 'add', 'ios');

const unteamed = readFileSync(PBX, 'utf8').replace(
  /^\s*DEVELOPMENT_TEAM = [^;]+;\n/gm,
  ''
);
const targeted = patch(
  unteamed,
  /IPHONEOS_DEPLOYMENT_TARGET = [\d.]+;/g,
  'IPHONEOS_DEPLOYMENT_TARGET = 26.0;'
);
const padOnly = patch(
  targeted,
  /TARGETED_DEVICE_FAMILY = [^;]+;/g,
  'TARGETED_DEVICE_FAMILY = 2;'
);
writeFileSync(
  PBX,
  patch(
    padOnly,
    /^(\s*)(INFOPLIST_FILE = App\/Info\.plist;)/gm,
    `$1DEVELOPMENT_TEAM = ${TEAM};\n$1$2`
  )
);

const plist = (...args: string[]) => run('plutil', ...args, PLIST);
plist('-replace', 'UIRequiredDeviceCapabilities', '-json', '["arm64"]');
plist('-replace', 'UISupportedInterfaceOrientations', '-json', LANDSCAPE);
plist('-replace', 'UISupportedInterfaceOrientations~ipad', '-json', LANDSCAPE);
plist('-replace', 'UIRequiresFullScreen', '-bool', 'YES');

writeFileSync(`${APP}/Base.lproj/LaunchScreen.storyboard`, LAUNCH);

rmSync(`${APP}/Assets.xcassets/Splash.imageset`, {
  recursive: true,
  force: true,
});
rmSync(ICONS, { recursive: true, force: true });
mkdirSync(ICONS);
writeFileSync(`${ICONS}/AppIcon-1024.png`, await icon());
writeFileSync(
  `${ICONS}/Contents.json`,
  `${JSON.stringify(CONTENTS, null, 2)}\n`
);
