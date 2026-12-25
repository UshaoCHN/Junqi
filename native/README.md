# 离线安装包

三个版本共用一次 `npm run build` 生成的网页资源，均在设备本地执行 AI。Windows 和 Android 直接调用系统 WebView。构建不需要 Rust、Gradle 或 Android NDK。

## 安装

- Windows 10 1607 及以上的 x64 系统需要 .NET Framework 4.6.2 或更高版本，以及 [WebView2 Evergreen Runtime](https://developer.microsoft.com/microsoft-edge/webview2/)。建议使用最新系统补丁。安装版写入当前用户的应用目录。免安装版需要完整解压后双击 Junqi.exe。两个版本共用 `%LOCALAPPDATA%\Junqi\Profile` 中的存档，卸载后仍保留。安装器和程序未经 Authenticode 代码签名。
- Android 10 及以上需使用较新的系统 WebView。请安装签名版 Junqi-Android.apk。应用无需联网权限。卸载会删除本地存档。
- 网页版需要静态 HTTP 服务器，保留 assets 目录，直接双击 HTML 可能阻止加载 AI 线程。

## 构建

GitHub Actions 中手动运行 Build desktop and Android packages，或推送 v 开头的标签。工作流仅保留构建产物，Android 产物尚未签名，不能直接安装。密钥留在发行机器上。

Linux 手工构建需要 Node 24、.NET SDK 8、NSIS 3、ImageMagick、librsvg2-bin、zip、unzip、curl、JDK 17 和 Android SDK。请将 ANDROID_HOME 指向 SDK。Windows 构建会下载并校验微软 .NET Framework 参考程序集和 WebView2 SDK。Android 构建使用 SDK 35 和 Build Tools 35.0.0，只有 Java 运行环境时也可设置 ECJ_JAR 指向 Eclipse Java Compiler 3.39.0。

```sh
npm ci
npm test
npm run build
bash native/windows/build.sh
bash native/android/build.sh
bash native/check.sh
```

目标目录为 target/windows、target/android。Windows 安装器使用 32 位 NSIS 启动程序，安装前检查系统架构，实际运行的 Junqi.exe 和 WebView2Loader.dll 均为 x64。

## Android 更新签名

同一应用的更新必须沿用首次发行的签名。保留应用 ID 和原始 PKCS12 密钥库，每次更新递增 AndroidManifest.xml 的 versionCode，并同步更新 versionName、Windows 程序和安装器的版本。请在仓库外保存 android.p12（别名 junqi）和单行密码文件 android.pass，限制为仅本人可读并单独加密备份。不要提交或附加到公开发行包。

```sh
export JUNQI_SIGN_DIR="$HOME/.config/junqi-signing"
bash native/android/build.sh
```

脚本发现该变量后生成并验证 Junqi-Android.apk。也可以将工作流下载的未签名产物放到当前目录后离线签名。

```sh
tool="$ANDROID_HOME/build-tools/35.0.0/apksigner"
"$tool" sign --ks "$JUNQI_SIGN_DIR/android.p12" --ks-key-alias junqi \
  --ks-pass "file:$JUNQI_SIGN_DIR/android.pass" --out Junqi-Android.apk Junqi-unsigned.apk
"$tool" verify --verbose --print-certs Junqi-Android.apk
```

## 设备验收

建议在 Windows 10、11 与 Android 10 和新版系统上分别验证首次启动、断网运行、AI 提示和落子、切换主题、恢复存档、窗口变化或旋转屏幕及原位升级。静态文件检查和签名验证无法代替设备验收。
