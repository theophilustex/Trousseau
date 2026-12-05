const { withAndroidManifest } = require('expo/config-plugins');

/**
 * Enables cleartext HTTP traffic in Android release builds so the Trousseau
 * mobile companion app can connect to self-hosted LAN / Tailscale HTTP servers
 * (e.g. http://192.168.1.50:4000).
 */
module.exports = function withCleartextTraffic(config) {
  return withAndroidManifest(config, (config) => {
    const application = config.modResults.manifest.application?.[0];
    if (application && application.$) {
      application.$['android:usesCleartextTraffic'] = 'true';
    }
    return config;
  });
};
