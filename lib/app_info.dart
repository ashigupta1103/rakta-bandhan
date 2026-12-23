/// Shown in the More sheet. Keep in step with `version:` in pubspec.yaml
/// (test/app_info_test.dart fails if they drift apart).
const kAppVersion = '1.0.0';

/// The +N build number in pubspec.yaml (Android versionCode). The splash
/// compares it with `config/app.min_build` to ask for an update. Same test.
const kBuildNumber = 1;
