const fs = require('node:fs');
const path = require('node:path');
const {
  withDangerousMod,
  withProjectBuildGradle,
} = require('@expo/config-plugins');

function replaceOnce(contents, before, after, file) {
  if (contents.includes(after)) return contents;
  if (!contents.includes(before)) {
    throw new Error(`Could not apply Android 15 edge-to-edge fix to ${file}.`);
  }
  return contents.replace(before, after);
}

function patchReactNative(projectRoot) {
  const statusBarPath = path.join(
    projectRoot,
    'node_modules/react-native/ReactAndroid/src/main/java/com/facebook/react/modules/statusbar/StatusBarModule.kt',
  );
  let statusBar = fs.readFileSync(statusBarPath, 'utf8');
  if (!statusBar.includes('import android.os.Build')) {
    const buildImportAnchor = 'import android.animation.ValueAnimator\n';
    if (!statusBar.includes(buildImportAnchor)) {
      throw new Error(
        `Could not add Android version import to ${statusBarPath}.`,
      );
    }
    statusBar = statusBar.replace(
      buildImportAnchor,
      'import android.animation.ValueAnimator\nimport android.os.Build\n',
    );
  }
  statusBar = replaceOnce(
    statusBar,
    `    val statusBarColor =\n        currentActivity?.window?.statusBarColor?.let { color ->\n          String.format("#%06X", 0xFFFFFF and color)\n        } ?: "black"`,
    `    // Android 15 enforces edge-to-edge and deprecates reading the bar color.\n    val statusBarColor =\n        if (Build.VERSION.SDK_INT >= 35) {\n          "black"\n        } else {\n          currentActivity?.window?.statusBarColor?.let { color ->\n            String.format("#%06X", 0xFFFFFF and color)\n          } ?: "black"\n        }`,
    statusBarPath,
  );
  fs.writeFileSync(statusBarPath, statusBar);

  const windowUtilPath = path.join(
    projectRoot,
    'node_modules/react-native/ReactAndroid/src/main/java/com/facebook/react/views/view/WindowUtil.kt',
  );
  let windowUtil = fs.readFileSync(windowUtilPath, 'utf8');
  windowUtil = replaceOnce(
    windowUtil,
    '  statusBarColor = Color.TRANSPARENT',
    `  // Bar colors are controlled by system insets on Android 15+.\n  if (Build.VERSION.SDK_INT < 35) {\n    statusBarColor = Color.TRANSPARENT\n  }`,
    windowUtilPath,
  );
  windowUtil = replaceOnce(
    windowUtil,
    '    navigationBarColor = Color.TRANSPARENT',
    `    if (Build.VERSION.SDK_INT < 35) {\n      navigationBarColor = Color.TRANSPARENT\n    }`,
    windowUtilPath,
  );
  windowUtil = replaceOnce(
    windowUtil,
    '    navigationBarColor =\n        if (isAppearanceLightNavigationBars) LightNavigationBarColor else DarkNavigationBarColor',
    `    if (Build.VERSION.SDK_INT < 35) {\n      navigationBarColor =\n          if (isAppearanceLightNavigationBars) LightNavigationBarColor else DarkNavigationBarColor\n    }`,
    windowUtilPath,
  );
  fs.writeFileSync(windowUtilPath, windowUtil);
}

module.exports = (config) => {
  config = withDangerousMod(config, [
    'android',
    async (config) => {
      patchReactNative(config.modRequest.projectRoot);
      return config;
    },
  ]);

  return withProjectBuildGradle(config, (config) => {
    const marker = '// Android 15 edge-to-edge compatibility';
    if (!config.modResults.contents.includes(marker)) {
      config.modResults.contents += `\n\n${marker}\nallprojects {\n  configurations.configureEach {\n    resolutionStrategy.eachDependency { details ->\n      if (details.requested.group == 'com.google.android.material' && details.requested.name == 'material') {\n        details.useVersion '1.14.0'\n        details.because 'Material 1.14.0 avoids deprecated Android 15 bottom-sheet bar color calls'\n      }\n    }\n  }\n}\n`;
    }
    return config;
  });
};
