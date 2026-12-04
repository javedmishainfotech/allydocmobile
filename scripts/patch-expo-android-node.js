#!/usr/bin/env node
/**
 * Android Studio's Gradle daemon uses a native process launcher that ignores
 * Java-level PATH mutations. Bare `node` therefore fails unless the binary is
 * on the GUI app PATH (/usr/bin) or every call uses an absolute path.
 *
 * This postinstall rewrite pins absolute node paths into Expo/RN Gradle sources.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');

function resolveNodeBinary() {
  const candidates = [
    process.env.NODE_BINARY,
    '/usr/local/bin/node',
    '/opt/homebrew/bin/node',
    process.env.ProgramFiles ? path.join(process.env.ProgramFiles, 'nodejs', 'node.exe') : null,
  ].filter(Boolean);

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }

  return process.execPath || 'node';
}

// Kotlin/Groovy/Gradle-Kotlin-DSL string literals only treat backslash as an
// escape character, so a raw Windows path (e.g. from process.execPath) breaks
// compilation with "Unsupported escape sequence". Forward slashes work fine in
// File()/exec() on Windows too, so normalize before splicing into source.
const NODE = resolveNodeBinary().replace(/\\/g, '/');

const TARGETS = [
  // Expo autolinking / settings
  'node_modules/expo-modules-autolinking/android/expo-gradle-plugin/expo-autolinking-plugin-shared/src/main/kotlin/expo/modules/plugin/AutolinkingCommandBuilder.kt',
  'node_modules/expo-modules-autolinking/android/expo-gradle-plugin/expo-autolinking-settings-plugin/src/main/kotlin/expo/modules/plugin/ExpoAutolinkingSettingsPlugin.kt',
  'node_modules/expo-modules-autolinking/android/expo-gradle-plugin/expo-autolinking-settings-plugin/src/main/kotlin/expo/modules/plugin/ExpoAutolinkingSettingsExtension.kt',
  'node_modules/expo-modules-autolinking/android/expo-gradle-plugin/expo-autolinking-plugin/src/main/kotlin/expo/modules/plugin/GenerateInlineModulesTask.kt',
  'node_modules/expo-modules-core/expo-module-gradle-plugin/src/main/kotlin/expo/modules/plugin/gradle/ExpoGradleHelperExtension.kt',
  // Expo constants config generation
  'node_modules/expo-constants/scripts/get-app-config-android.gradle',
  // Common RN libraries that resolve paths via node during config
  'node_modules/react-native-reanimated/android/build.gradle.kts',
  'node_modules/react-native-worklets/android/build.gradle.kts',
  'node_modules/react-native-svg/android/build.gradle',
  'node_modules/react-native-screens/android/build.gradle',
  'node_modules/@react-native/gradle-plugin/react-native-gradle-plugin/src/main/kotlin/com/facebook/react/utils/PathUtils.kt',
];

const NODE_HELPER = `package expo.modules.plugin

import java.io.File

object NodeBinary {
  fun resolve(): String {
    System.getenv("NODE_BINARY")
      ?.takeIf { it.isNotBlank() && File(it).exists() }
      ?.let { return it }

    listOf(
      "/usr/local/bin/node",
      "/opt/homebrew/bin/node",
    ).forEach { candidate ->
      if (File(candidate).exists()) {
        return candidate
      }
    }

    return "node"
  }
}
`;

function writeExpoNodeHelper() {
  const helperPath = path.join(
    ROOT,
    'node_modules/expo-modules-autolinking/android/expo-gradle-plugin/expo-autolinking-plugin-shared/src/main/kotlin/expo/modules/plugin/NodeBinary.kt',
  );
  fs.mkdirSync(path.dirname(helperPath), { recursive: true });
  fs.writeFileSync(helperPath, NODE_HELPER);
}

function patchContents(filePath, contents) {
  let next = contents;
  const before = next;

  // Prefer shared helper inside expo-modules-autolinking sources.
  if (filePath.includes('expo-modules-autolinking/android/expo-gradle-plugin')) {
    next = next.replaceAll('commandLine("node",', 'commandLine(NodeBinary.resolve(),');
    next = next.replace(
      /private val baseCommand = listOf\(\s*"node",/,
      `private val baseCommand = listOf(\n    NodeBinary.resolve(),`,
    );
    next = next.replace(
      /(\n\s*)"node",(\n\s*"--no-warnings")/,
      `$1NodeBinary.resolve(),$2`,
    );
  } else {
    // Everywhere else: hard-pin the absolute node binary for this machine.
    next = next.replaceAll('commandLine("node",', `commandLine("${NODE}",`);
    next = next.replaceAll("commandLine('node',", `commandLine('${NODE}',`);
  }

  // expo-constants fallback list
  next = next.replace(
    'def nodeExecutableAndArgs = config.nodeExecutableAndArgs ?: ["node"]',
    `def nodeExecutableAndArgs = config.nodeExecutableAndArgs ?: ["${NODE}"]`,
  );

  if (next !== before) {
    fs.writeFileSync(filePath, next);
    return true;
  }
  return false;
}

writeExpoNodeHelper();

let patched = 0;
for (const relative of TARGETS) {
  const filePath = path.join(ROOT, relative);
  if (!fs.existsSync(filePath)) {
    console.warn(`[patch-expo-android-node] skip missing ${relative}`);
    continue;
  }
  const contents = fs.readFileSync(filePath, 'utf8');
  if (patchContents(filePath, contents)) {
    patched += 1;
    console.log(`[patch-expo-android-node] patched ${relative}`);
  }
}

console.log(
  `[patch-expo-android-node] done (node=${NODE}, files changed=${patched})`,
);
