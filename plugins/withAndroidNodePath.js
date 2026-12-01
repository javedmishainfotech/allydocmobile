const { withDangerousMod, createRunOncePlugin } = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');

/**
 * Android Studio (GUI) often launches Gradle with a PATH that omits Homebrew's
 * /usr/local/bin, so settings.gradle fails with: starting process 'command node'.
 * Re-applies absolute node paths + PATH bootstrap after each prebuild.
 */

const PATH_BOOTSTRAP = `  // Android Studio GUI daemons often omit Homebrew from PATH, so bare \`node\` fails.
  (() -> {
    def current = System.getenv("PATH") ?: ""
    def extras = ["/usr/local/bin", "/opt/homebrew/bin"]
    def missing = extras.findAll { dir ->
      !current.split(":").contains(dir) && new File(dir).isDirectory()
    }
    if (missing.isEmpty()) {
      return
    }
    def newPath = missing.join(":") + ":" + current
    try {
      def env = System.getenv()
      def field = env.getClass().getDeclaredField("m")
      field.setAccessible(true)
      field.get(env).put("PATH", newPath)
    } catch (Throwable ignored) {
      try {
        def pe = Class.forName("java.lang.ProcessEnvironment")
        def theEnvironment = pe.getDeclaredField("theEnvironment")
        theEnvironment.setAccessible(true)
        theEnvironment.get(null).put("PATH", newPath)
        def caseField = pe.getDeclaredField("theCaseInsensitiveEnvironment")
        caseField.setAccessible(true)
        def caseMap = caseField.get(null)
        if (caseMap != null) {
          caseMap.put("PATH", newPath)
        }
      } catch (Throwable ignored2) {
      }
    }
  })()

  def nodeBinary = [
    System.getenv("NODE_BINARY"),
    "/usr/local/bin/node",
    "/opt/homebrew/bin/node",
    "node"
  ].find { candidate ->
    candidate && (candidate == "node" || new File(candidate).exists())
  }

`;

function patchSettingsGradle(contents) {
  if (contents.includes('Android Studio GUI daemons often omit Homebrew')) {
    return contents;
  }

  let next = contents;
  if (!next.includes('def nodeBinary = [')) {
    next = next.replace('pluginManagement {\n', `pluginManagement {\n${PATH_BOOTSTRAP}`);
  }
  next = next.replaceAll('commandLine("node",', 'commandLine(nodeBinary,');
  return next;
}

function patchAppBuildGradle(contents) {
  let next = contents;

  if (!next.includes('def nodeBinary = [')) {
    next = next.replace(
      'def projectRoot = rootDir.getAbsoluteFile().getParentFile().getAbsolutePath()',
      `def projectRoot = rootDir.getAbsoluteFile().getParentFile().getAbsolutePath()
def nodeBinary = [
    System.getenv("NODE_BINARY"),
    "/usr/local/bin/node",
    "/opt/homebrew/bin/node",
    "node"
].find { candidate ->
    candidate && (candidate == "node" || new File(candidate).exists())
}`,
    );
  }

  next = next.replaceAll('["node",', '[nodeBinary,');

  if (!next.includes('nodeExecutableAndArgs')) {
    next = next.replace(
      'react {',
      'react {\n    nodeExecutableAndArgs = [nodeBinary]',
    );
  } else {
    next = next.replace(
      /\/\/\s*nodeExecutableAndArgs = \["node"\]/,
      'nodeExecutableAndArgs = [nodeBinary]',
    );
    next = next.replace(
      /nodeExecutableAndArgs = \["node"\]/,
      'nodeExecutableAndArgs = [nodeBinary]',
    );
  }

  return next;
}

function patchGradlew(contents) {
  const marker = '# Ensure node is on PATH for Android Studio Gradle daemons';
  if (contents.includes(marker)) {
    return contents;
  }

  const injection = `${marker}
export PATH="/usr/local/bin:/opt/homebrew/bin:$PATH"

`;

  if (contents.includes('# Attempt to set APP_HOME')) {
    return contents.replace('# Attempt to set APP_HOME', `${injection}# Attempt to set APP_HOME`);
  }

  return injection + contents;
}

const withAndroidNodePath = (config) => {
  return withDangerousMod(config, [
    'android',
    async (modConfig) => {
      const androidRoot = modConfig.modRequest.platformProjectRoot;

      const settingsPath = path.join(androidRoot, 'settings.gradle');
      if (fs.existsSync(settingsPath)) {
        const settings = fs.readFileSync(settingsPath, 'utf8');
        fs.writeFileSync(settingsPath, patchSettingsGradle(settings));
      }

      const appGradlePath = path.join(androidRoot, 'app', 'build.gradle');
      if (fs.existsSync(appGradlePath)) {
        const appGradle = fs.readFileSync(appGradlePath, 'utf8');
        fs.writeFileSync(appGradlePath, patchAppBuildGradle(appGradle));
      }

      const gradlewPath = path.join(androidRoot, 'gradlew');
      if (fs.existsSync(gradlewPath)) {
        const gradlew = fs.readFileSync(gradlewPath, 'utf8');
        fs.writeFileSync(gradlewPath, patchGradlew(gradlew));
      }

      return modConfig;
    },
  ]);
};

module.exports = createRunOncePlugin(
  withAndroidNodePath,
  'withAndroidNodePath',
  '1.0.0',
);
