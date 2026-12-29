/*
 * This file is part of the Cfx project - https://cfx.re/
 *
 * See LICENSE in the root of the source tree for information
 * regarding licensing.
 */

// The launcher projects may still include this file via a source glob and use
// StdInc.h as their PCH. The standalone CEF target builds this header normally
// because that project disables PCH.
#include "StdInc.h"

#if defined(GTMP_NATIVE_UI_PLUGIN)

#ifndef NOMINMAX
#define NOMINMAX
#endif
#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif

#include <windows.h>
#include <shellapi.h>
#include <shlobj.h>
#include <shobjidl.h>
#include <shlwapi.h>
#include <delayimp.h>
#include <winver.h>
#include <knownfolders.h>

#include <include/cef_app.h>
#include <include/cef_browser.h>
#include <include/cef_client.h>
#include <include/cef_command_line.h>
#include <include/internal/cef_types.h> // CEF 144 defines ERR_* codes here.
#include <include/cef_parser.h>
#include <include/cef_request.h>
#include <include/cef_values.h>
#include <include/wrapper/cef_message_router.h>

#include <algorithm>
#include <cstdint>
#include <filesystem>
#include <fstream>
#include <iterator>
#include <string>
#include <string_view>
#include <utility>
#include <vector>

namespace
{
constexpr UINT WM_GTMP_BROWSER_READY = WM_APP + 0x421;
constexpr UINT WM_GTMP_BROWSER_CLOSED = WM_APP + 0x422;
constexpr wchar_t WINDOW_CLASS_NAME[] = L"GTMP.NativeLauncher.CEF.v1";

HWND g_mainWindow = nullptr;
bool g_cefInitialized = false;
bool g_isFullscreen = false;
DWORD_PTR g_windowedStyle = 0;
WINDOWPLACEMENT g_windowedPlacement{ sizeof(WINDOWPLACEMENT) };
std::wstring g_userDataDirectory;

std::wstring ModuleDirectory()
{
	std::vector<wchar_t> buffer(32768);
	const DWORD size = GetModuleFileNameW(nullptr, buffer.data(), static_cast<DWORD>(buffer.size()));
	if (size == 0 || size >= buffer.size()) return {};
	return std::filesystem::path(std::wstring(buffer.data(), size)).parent_path().wstring();
}

bool FileExists(const std::filesystem::path& path)
{
	const auto attributes = GetFileAttributesW(path.c_str());
	return attributes != INVALID_FILE_ATTRIBUTES && (attributes & FILE_ATTRIBUTE_DIRECTORY) == 0;
}

std::wstring EnsureUserDataDirectory()
{
	if (!g_userDataDirectory.empty()) return g_userDataDirectory;

	PWSTR localAppData = nullptr;
	if (FAILED(SHGetKnownFolderPath(FOLDERID_LocalAppData, KF_FLAG_CREATE, nullptr, &localAppData)) || !localAppData)
	{
		return {};
	}

	try
	{
		const auto directory = std::filesystem::path(localAppData) / L"GTMP" / L"GTMP.app";
		std::filesystem::create_directories(directory);
		g_userDataDirectory = directory.wstring();
	}
	catch (...)
	{
		g_userDataDirectory.clear();
	}

	CoTaskMemFree(localAppData);
	return g_userDataDirectory;
}

void AppendNativeUiDiagnostic(const std::string& message)
{
	try
	{
		const auto userData = EnsureUserDataDirectory();
		if (userData.empty()) return;

		const auto logPath = std::filesystem::path(userData) / L"launcher-ui-diagnostics.log";
		std::ofstream output(logPath, std::ios::binary | std::ios::app);
		if (!output) return;

		output << GetCurrentProcessId() << '\t' << GetTickCount64() << '\t' << message << "\r\n";
	}
	catch (...)
	{
	}
}

std::string WideToUtf8(std::wstring_view value)
{
	if (value.empty()) return {};
	const int length = WideCharToMultiByte(CP_UTF8, 0, value.data(), static_cast<int>(value.size()), nullptr, 0, nullptr, nullptr);
	if (length <= 0) return {};
	std::string result(static_cast<size_t>(length), '\0');
	WideCharToMultiByte(CP_UTF8, 0, value.data(), static_cast<int>(value.size()), result.data(), length, nullptr, nullptr);
	return result;
}

CefRefPtr<CefValue> MakeJsonValue()
{
	return CefValue::Create();
}

std::string SerializeJson(CefRefPtr<CefValue> value)
{
	return CefWriteJSON(value, JSON_WRITER_DEFAULT).ToString();
}

std::string VersionString()
{
	const std::filesystem::path executable = std::filesystem::path(ModuleDirectory()) / L"GTMP.exe";
	DWORD ignored = 0;
	const DWORD size = GetFileVersionInfoSizeW(executable.c_str(), &ignored);
	if (size == 0) return "3.0.10";

	std::vector<uint8_t> data(size);
	if (!GetFileVersionInfoW(executable.c_str(), 0, size, data.data())) return "3.0.10";

	VS_FIXEDFILEINFO* info = nullptr;
	UINT infoSize = 0;
	if (!VerQueryValueW(data.data(), L"\\", reinterpret_cast<void**>(&info), &infoSize) || !info)
	{
		return "3.0.10";
	}

	return std::to_string(HIWORD(info->dwFileVersionMS)) + "."
		+ std::to_string(LOWORD(info->dwFileVersionMS)) + "."
		+ std::to_string(HIWORD(info->dwFileVersionLS)) + "."
		+ std::to_string(LOWORD(info->dwFileVersionLS));
}

std::string DeviceId()
{
	const auto dataDirectory = EnsureUserDataDirectory();
	if (dataDirectory.empty()) return "dev-unknown";

	const auto idPath = std::filesystem::path(dataDirectory) / L"stark-device.id";
	try
	{
		std::ifstream input(idPath, std::ios::binary);
		std::string existing;
		if (input && std::getline(input, existing) && existing.rfind("dev-", 0) == 0 && existing.size() <= 80)
		{
			return existing;
		}

		GUID guid{};
		if (FAILED(CoCreateGuid(&guid))) return "dev-unknown";

		wchar_t guidText[64]{};
		if (StringFromGUID2(guid, guidText, static_cast<int>(std::size(guidText))) == 0) return "dev-unknown";
		std::wstring compact(guidText);
		compact.erase(std::remove_if(compact.begin(), compact.end(), [](wchar_t ch) { return ch == L'{' || ch == L'}' || ch == L'-'; }), compact.end());
		const std::string created = "dev-" + WideToUtf8(compact);

		std::ofstream output(idPath, std::ios::binary | std::ios::trunc);
		if (!output) return "dev-unknown";
		output << created << '\n';
		return created;
	}
	catch (...)
	{
		return "dev-unknown";
	}
}

bool IsGtaExecutableIn(const std::wstring& directory)
{
	if (directory.empty()) return false;
	return FileExists(std::filesystem::path(directory) / L"GTA5.exe");
}

bool ReadInstallFolder(HKEY hive, const wchar_t* keyPath, std::wstring& output)
{
	HKEY key = nullptr;
	if (RegOpenKeyExW(hive, keyPath, 0, KEY_QUERY_VALUE | KEY_WOW64_64KEY, &key) != ERROR_SUCCESS)
	{
		return false;
	}

	DWORD type = 0;
	DWORD byteCount = 0;
	LONG result = RegQueryValueExW(key, L"InstallFolder", nullptr, &type, nullptr, &byteCount);
	if (result != ERROR_SUCCESS || (type != REG_SZ && type != REG_EXPAND_SZ) || byteCount < sizeof(wchar_t))
	{
		RegCloseKey(key);
		return false;
	}

	std::vector<wchar_t> value(byteCount / sizeof(wchar_t) + 1, L'\0');
	result = RegQueryValueExW(key, L"InstallFolder", nullptr, &type, reinterpret_cast<BYTE*>(value.data()), &byteCount);
	RegCloseKey(key);
	if (result != ERROR_SUCCESS) return false;

	std::wstring path(value.data());
	if (type == REG_EXPAND_SZ)
	{
		std::vector<wchar_t> expanded(32768);
		const DWORD length = ExpandEnvironmentStringsW(path.c_str(), expanded.data(), static_cast<DWORD>(expanded.size()));
		if (length == 0 || length >= expanded.size()) return false;
		path.assign(expanded.data(), length - 1);
	}

	if (!IsGtaExecutableIn(path)) return false;
	output = std::move(path);
	return true;
}

std::wstring DetectGtaPath()
{
	std::wstring result;
	const wchar_t* registryKeys[] = {
		L"SOFTWARE\\Rockstar Games\\Grand Theft Auto V",
		L"SOFTWARE\\WOW6432Node\\Rockstar Games\\Grand Theft Auto V",
	};
	for (const auto* key : registryKeys)
	{
		if (ReadInstallFolder(HKEY_LOCAL_MACHINE, key, result)) return result;
	}

	const wchar_t* commonPaths[] = {
		L"C:\\Program Files\\Rockstar Games\\Grand Theft Auto V",
		L"C:\\Program Files (x86)\\Rockstar Games\\Grand Theft Auto V",
		L"D:\\Program Files\\Rockstar Games\\Grand Theft Auto V",
		L"C:\\Program Files (x86)\\Steam\\steamapps\\common\\Grand Theft Auto V",
		L"C:\\Program Files\\Epic Games\\GTA5",
	};
	for (const auto* candidate : commonPaths)
	{
		if (IsGtaExecutableIn(candidate)) return candidate;
	}
	return {};
}

std::wstring OpenDirectoryDialog(HWND owner)
{
	IFileOpenDialog* dialog = nullptr;
	const HRESULT createResult = CoCreateInstance(CLSID_FileOpenDialog, nullptr, CLSCTX_INPROC_SERVER, IID_PPV_ARGS(&dialog));
	if (FAILED(createResult) || !dialog) return {};

	FILEOPENDIALOGOPTIONS options{};
	if (SUCCEEDED(dialog->GetOptions(&options)))
	{
		dialog->SetOptions(options | FOS_PICKFOLDERS | FOS_FORCEFILESYSTEM | FOS_PATHMUSTEXIST);
	}

	std::wstring result;
	if (SUCCEEDED(dialog->Show(owner)))
	{
		IShellItem* item = nullptr;
		if (SUCCEEDED(dialog->GetResult(&item)) && item)
		{
			PWSTR path = nullptr;
			if (SUCCEEDED(item->GetDisplayName(SIGDN_FILESYSPATH, &path)) && path)
			{
				result = path;
				CoTaskMemFree(path);
			}
			item->Release();
		}
	}

	dialog->Release();
	return result;
}

std::wstring FileUrl(const std::filesystem::path& path)
{
	std::wstring normalized = path.wstring();
	DWORD length = 32768;
	std::wstring url(length, L'\0');
	const HRESULT result = UrlCreateFromPathW(normalized.c_str(), url.data(), &length, 0);
	if (FAILED(result)) return {};
	url.resize(wcslen(url.c_str()));
	return url;
}

void OpenExternalUrl(const std::wstring& url)
{
	if (url.rfind(L"https://", 0) == 0 || url.rfind(L"http://", 0) == 0 || url.rfind(L"gt://", 0) == 0)
	{
		ShellExecuteW(g_mainWindow, L"open", url.c_str(), nullptr, nullptr, SW_SHOWNORMAL);
	}
}

CefRefPtr<CefValue> MakeStringValue(const CefString& value)
{
	auto result = MakeJsonValue();
	result->SetString(value);
	return result;
}

CefRefPtr<CefValue> MakeBoolValue(bool value)
{
	auto result = MakeJsonValue();
	result->SetBool(value);
	return result;
}

CefRefPtr<CefValue> MakeNullValue()
{
	auto result = MakeJsonValue();
	result->SetNull();
	return result;
}

CefRefPtr<CefValue> MakeConnectFailure()
{
	auto object = CefDictionaryValue::Create();
	object->SetBool("success", false);
	object->SetString("error", "اتصال از پوستهٔ Native هنوز پیاده‌سازی نشده است؛ مسیر Electron تا تکمیل bridge اتصال بازنشسته نمی‌شود.");
	auto result = MakeJsonValue();
	result->SetDictionary(object);
	return result;
}

CefRefPtr<CefValue> MakeRepairResult()
{
	auto object = CefDictionaryValue::Create();
	object->SetBool("updating", false);
	object->SetString("message", "Native self-repair is not implemented yet; the existing Electron release path remains available.");
	auto result = MakeJsonValue();
	result->SetDictionary(object);
	return result;
}

std::string GetArgString(CefRefPtr<CefDictionaryValue> args, const char* key)
{
	return args ? args->GetString(key).ToString() : std::string();
}

void LoadHtml(CefRefPtr<CefFrame> frame, std::string_view html)
{
	if (!frame) return;

	const CefString encodedHtml = CefBase64Encode(html.data(), html.size());
	frame->LoadURL("data:text/html;charset=utf-8;base64," + encodedHtml.ToString());
}

class LauncherClient;

class NativeQueryHandler final : public CefMessageRouterBrowserSide::Handler
{
public:
	NativeQueryHandler(HWND owner, std::wstring allowedUiPrefix)
		: owner_(owner), allowedUiPrefix_(std::move(allowedUiPrefix))
	{
	}

	bool OnQuery(CefRefPtr<CefBrowser> browser, CefRefPtr<CefFrame> frame, int64_t queryId,
		const CefString& request, bool persistent,
		CefRefPtr<CefMessageRouterBrowserSide::Callback> callback) override
	{
		CefRefPtr<CefValue> parsed = CefParseJSON(request, JSON_PARSER_RFC);
		if (!parsed || parsed->GetType() != VTYPE_DICTIONARY)
		{
			callback->Failure(400, "Invalid native bridge request.");
			return true;
		}

		const std::wstring frameUrl = frame ? frame->GetURL().ToWString() : std::wstring();
		if (allowedUiPrefix_.empty() || frameUrl.rfind(L"file:", 0) != 0
			|| frameUrl.size() < allowedUiPrefix_.size()
			|| _wcsnicmp(frameUrl.c_str(), allowedUiPrefix_.c_str(), allowedUiPrefix_.size()) != 0)
		{
			callback->Failure(403, "Native bridge is restricted to the staged GTMP UI.");
			return true;
		}

		const CefRefPtr<CefDictionaryValue> requestObject = parsed->GetDictionary();
		const std::string action = requestObject->GetString("action").ToString();
		CefRefPtr<CefDictionaryValue> args = requestObject->GetDictionary("args");
		if (!args) args = CefDictionaryValue::Create();

		if (action == "window.startDrag")
		{
			POINT cursor{};
			if (!GetCursorPos(&cursor))
			{
				callback->Failure(GetLastError(), "Could not read the pointer position for window dragging.");
			}
			else
			{
				ReleaseCapture();
				PostMessageW(owner_, WM_NCLBUTTONDOWN, HTCAPTION, MAKELPARAM(cursor.x, cursor.y));
				callback->Success(SerializeJson(MakeNullValue()));
			}
		}
		else if (action == "window.minimize")
		{
			ShowWindow(owner_, SW_MINIMIZE);
			callback->Success(SerializeJson(MakeNullValue()));
		}
		else if (action == "window.maximize")
		{
			ShowWindow(owner_, IsZoomed(owner_) ? SW_RESTORE : SW_MAXIMIZE);
			callback->Success(SerializeJson(MakeNullValue()));
		}
		else if (action == "window.close")
		{
			PostMessageW(owner_, WM_CLOSE, 0, 0);
			callback->Success(SerializeJson(MakeNullValue()));
		}
		else if (action == "window.isMaximized")
		{
			callback->Success(SerializeJson(MakeBoolValue(IsZoomed(owner_) || g_isFullscreen)));
		}
		else if (action == "window.setFullscreen")
		{
			const bool enable = args->GetBool("on");
			if (enable && !g_isFullscreen)
			{
				g_windowedPlacement.length = sizeof(g_windowedPlacement);
				GetWindowPlacement(owner_, &g_windowedPlacement);
				g_windowedStyle = static_cast<DWORD_PTR>(GetWindowLongPtrW(owner_, GWL_STYLE));
				SetWindowLongPtrW(owner_, GWL_STYLE, static_cast<LONG_PTR>(g_windowedStyle & ~(WS_OVERLAPPEDWINDOW)));
				MONITORINFO monitor{ sizeof(monitor) };
				if (GetMonitorInfoW(MonitorFromWindow(owner_, MONITOR_DEFAULTTONEAREST), &monitor))
				{
					SetWindowPos(owner_, HWND_TOP, monitor.rcMonitor.left, monitor.rcMonitor.top,
						monitor.rcMonitor.right - monitor.rcMonitor.left, monitor.rcMonitor.bottom - monitor.rcMonitor.top,
						SWP_NOOWNERZORDER | SWP_FRAMECHANGED);
					g_isFullscreen = true;
				}
			}
			else if (!enable && g_isFullscreen)
			{
				SetWindowLongPtrW(owner_, GWL_STYLE, static_cast<LONG_PTR>(g_windowedStyle));
				SetWindowPlacement(owner_, &g_windowedPlacement);
				SetWindowPos(owner_, nullptr, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOZORDER | SWP_NOOWNERZORDER | SWP_FRAMECHANGED);
				g_isFullscreen = false;
			}
			callback->Success(SerializeJson(MakeNullValue()));
		}
		else if (action == "fs.exists")
		{
			const std::wstring path = args->GetString("path").ToWString();
			const DWORD attributes = path.empty() ? INVALID_FILE_ATTRIBUTES : GetFileAttributesW(path.c_str());
			callback->Success(SerializeJson(MakeBoolValue(attributes != INVALID_FILE_ATTRIBUTES)));
		}
		else if (action == "fs.openDirectory")
		{
			const std::wstring path = OpenDirectoryDialog(owner_);
			if (path.empty()) callback->Success(SerializeJson(MakeNullValue()));
			else callback->Success(SerializeJson(MakeStringValue(path)));
		}
		else if (action == "gta.detectPath")
		{
			const std::wstring path = DetectGtaPath();
			if (path.empty()) callback->Success(SerializeJson(MakeNullValue()));
			else callback->Success(SerializeJson(MakeStringValue(path)));
		}
		else if (action == "app.getVersion")
		{
			callback->Success(SerializeJson(MakeStringValue(VersionString())));
		}
		else if (action == "app.getDeviceId")
		{
			callback->Success(SerializeJson(MakeStringValue(DeviceId())));
		}
		else if (action == "app.getPath")
		{
			const std::string name = GetArgString(args, "name");
			if (name == "userData" || name == "appData")
			{
				callback->Success(SerializeJson(MakeStringValue(EnsureUserDataDirectory())));
			}
			else
			{
				callback->Success(SerializeJson(MakeStringValue(CefString())));
			}
		}
		else if (action == "app.selfRepair")
		{
			callback->Success(SerializeJson(MakeRepairResult()));
		}
		else if (action == "client.connect")
		{
			callback->Success(SerializeJson(MakeConnectFailure()));
		}
		else
		{
			callback->Failure(404, "Unknown native bridge action.");
		}
		return true;
	}

	void OnQueryCanceled(CefRefPtr<CefBrowser> browser, CefRefPtr<CefFrame> frame, int64_t queryId) override
	{
	}

private:
	HWND owner_;
	std::wstring allowedUiPrefix_;
};

class LauncherClient final : public CefClient,
	public CefLifeSpanHandler,
	public CefLoadHandler,
	public CefRequestHandler
{
public:
	LauncherClient(HWND parent, std::wstring allowedUiPrefix, bool uiAvailable)
		: parent_(parent),
		  allowedUiPrefix_(std::move(allowedUiPrefix)),
		  uiAvailable_(uiAvailable),
		  queryHandler_(parent_, allowedUiPrefix_)
	{
	}

	bool InitializeMessageRouter()
	{
		// The CEF message router asserts browser UI-thread affinity. The client
		// object is created before CefInitialize, so defer router setup until
		// LauncherApp::OnContextInitialized on CEF's UI thread.
		if (router_) return true;

		CefMessageRouterConfig config;
		router_ = CefMessageRouterBrowserSide::Create(config);
		if (!router_) return false;

		router_->AddHandler(&queryHandler_, false);
		return true;
	}

	CefRefPtr<CefLifeSpanHandler> GetLifeSpanHandler() override { return this; }
	CefRefPtr<CefLoadHandler> GetLoadHandler() override { return this; }
	CefRefPtr<CefRequestHandler> GetRequestHandler() override { return this; }

	CefRefPtr<CefBrowser> GetBrowser() const { return browser_; }

	HWND GetBrowserWindow() const
	{
		return browser_ ? browser_->GetHost()->GetWindowHandle() : nullptr;
	}

	void CloseBrowser()
	{
		if (browser_) browser_->GetHost()->CloseBrowser(false);
		else PostMessageW(parent_, WM_GTMP_BROWSER_CLOSED, 0, 0);
	}

	void OnAfterCreated(CefRefPtr<CefBrowser> browser) override
	{
		browser_ = browser;
		const auto mainFrame = browser_ ? browser_->GetMainFrame() : nullptr;
		AppendNativeUiDiagnostic("OnAfterCreated url=" + (mainFrame ? mainFrame->GetURL().ToString() : std::string("<no-main-frame>")));
		if (!uiAvailable_ && browser_->GetMainFrame())
		{
			LoadHtml(browser_->GetMainFrame(),
				"<!doctype html><meta charset='utf-8'><title>GTMP Native UI</title>"
				"<style>body{margin:0;background:#070A12;color:#E6E8EE;font:16px Segoe UI,Arial;display:grid;place-items:center;height:100vh}"
				"main{max-width:680px;padding:36px;border:1px solid #D4AF3744;border-radius:20px;background:#11162A}h1{color:#FFD86B}code{color:#7DD3FC}</style>"
				"<main><h1>پوستهٔ Native GTMP آماده است</h1><p>فایل‌های رابط React در این بسته stage نشده‌اند.</p>"
				"<p>از پوشهٔ <code>components/launcher</code> دستور <code>npm run build:native-ui</code> را اجرا کن.</p></main>");
		}
		PostMessageW(parent_, WM_GTMP_BROWSER_READY, 0, 0);
	}

	bool DoClose(CefRefPtr<CefBrowser> browser) override
	{
		return false;
	}

	void OnBeforeClose(CefRefPtr<CefBrowser> browser) override
	{
		if (router_) router_->OnBeforeClose(browser);
		browser_ = nullptr;
		PostMessageW(parent_, WM_GTMP_BROWSER_CLOSED, 0, 0);
	}

	void OnLoadError(CefRefPtr<CefBrowser>, CefRefPtr<CefFrame> frame,
		ErrorCode errorCode, const CefString& errorText, const CefString& failedUrl) override
	{
		const std::string frameUrl = frame ? frame->GetURL().ToString() : std::string("<no-frame>");
		AppendNativeUiDiagnostic(
			"OnLoadError code=" + std::to_string(static_cast<int>(errorCode))
			+ " main=" + (frame && frame->IsMain() ? "1" : "0")
			+ " failed_url=" + failedUrl.ToString()
			+ " frame_url=" + frameUrl
			+ " error=" + errorText.ToString());
		if (errorCode == ERR_ABORTED || !frame || !frame->IsMain()) return;
		LoadHtml(frame,
			"<!doctype html><meta charset='utf-8'><title>GTMP Native UI</title>"
			"<body style='font:16px Segoe UI,Arial;background:#070A12;color:#E6E8EE;padding:40px'>"
			"<h2 style='color:#FFD86B'>بارگذاری رابط Native ناموفق بود</h2>"
			"<p>فایل‌های رابط را دوباره stage کن و مسیر CEF runtime را بررسی کن.</p></body>");
	}

	void OnLoadEnd(CefRefPtr<CefBrowser>, CefRefPtr<CefFrame> frame, int httpStatusCode) override
	{
		if (!frame) return;
		AppendNativeUiDiagnostic(
			"OnLoadEnd main=" + std::string(frame->IsMain() ? "1" : "0")
			+ " status=" + std::to_string(httpStatusCode)
			+ " url=" + frame->GetURL().ToString());
	}

	void OnRenderProcessTerminated(CefRefPtr<CefBrowser> browser, TerminationStatus status,
		int errorCode, const CefString& errorString) override
	{
		const auto mainFrame = browser ? browser->GetMainFrame() : nullptr;
		AppendNativeUiDiagnostic(
			"OnRenderProcessTerminated status=" + std::to_string(static_cast<int>(status))
			+ " error_code=" + std::to_string(errorCode)
			+ " error=" + errorString.ToString()
			+ " url=" + (mainFrame ? mainFrame->GetURL().ToString() : std::string("<no-main-frame>")));
	}

	bool OnBeforeBrowse(CefRefPtr<CefBrowser> browser, CefRefPtr<CefFrame> frame,
		CefRefPtr<CefRequest> request, bool userGesture, bool) override
	{
		const std::wstring url = request->GetURL().ToWString();
		if (url == L"about:blank" && frame && frame->IsMain() && !uiAvailable_)
		{
			if (router_) router_->OnBeforeBrowse(browser, frame);
			return false;
		}

		// LoadHtml uses a base64 data URL for the native fallback pages. These
		// documents cannot use the bridge because NativeQueryHandler accepts only
		// the staged file:// UI origin.
		if (url.rfind(L"data:text/html;charset=utf-8;base64,", 0) == 0 && frame && frame->IsMain())
		{
			if (router_) router_->OnBeforeBrowse(browser, frame);
			return false;
		}

		if (url.rfind(L"http://", 0) == 0 || url.rfind(L"https://", 0) == 0 || url.rfind(L"gt://", 0) == 0)
		{
			if (frame && frame->IsMain() && userGesture) OpenExternalUrl(url);
			return true;
		}

		if (url.rfind(L"file:", 0) == 0 && !allowedUiPrefix_.empty()
			&& url.size() >= allowedUiPrefix_.size()
			&& _wcsnicmp(url.c_str(), allowedUiPrefix_.c_str(), allowedUiPrefix_.size()) == 0)
		{
			if (router_) router_->OnBeforeBrowse(browser, frame);
			return false;
		}
		return true;
	}

	bool OnBeforePopup(CefRefPtr<CefBrowser> browser, CefRefPtr<CefFrame> frame, int popupId,
		const CefString& targetUrl, const CefString& targetFrameName,
		CefLifeSpanHandler::WindowOpenDisposition targetDisposition, bool userGesture, const CefPopupFeatures& popupFeatures,
		CefWindowInfo& windowInfo, CefRefPtr<CefClient>& client,
		CefBrowserSettings& settings, CefRefPtr<CefDictionaryValue>& extraInfo,
		bool* noJavascriptAccess) override
	{
		if (userGesture) OpenExternalUrl(targetUrl.ToWString());
		return true;
	}

	bool OnProcessMessageReceived(CefRefPtr<CefBrowser> browser, CefRefPtr<CefFrame> frame,
		CefProcessId sourceProcess, CefRefPtr<CefProcessMessage> message) override
	{
		return router_ && router_->OnProcessMessageReceived(browser, frame, sourceProcess, message);
	}

private:
	HWND parent_;
	std::wstring allowedUiPrefix_;
	bool uiAvailable_;
	NativeQueryHandler queryHandler_;
	CefRefPtr<CefBrowser> browser_;
	CefRefPtr<CefMessageRouterBrowserSide> router_;
	IMPLEMENT_REFCOUNTING(LauncherClient);
};

CefRefPtr<LauncherClient> g_client;

class LauncherRenderProcessHandler final : public CefRenderProcessHandler
{
public:
	void OnWebKitInitialized() override
	{
		CefMessageRouterConfig config;
		router_ = CefMessageRouterRendererSide::Create(config);
		CefRegisterExtension("gtmp/native", R"JS(
			(function() {
				function call(action, args) {
					return new Promise(function(resolve, reject) {
						if (typeof window.cefQuery !== 'function') {
							reject(new Error('Native bridge unavailable'));
							return;
						}
						window.cefQuery({
							request: JSON.stringify({ action: action, args: args || {} }),
							onSuccess: function(value) {
								try { resolve(JSON.parse(value)); } catch (_) { resolve(value); }
							},
							onFailure: function(_code, message) { reject(new Error(message || 'Native bridge error')); }
						});
					});
				}
				function noEvents() { return function() {}; }
				window.gtmp = {
					startDrag: function() { return call('window.startDrag'); },
					minimize: function() { return call('window.minimize'); },
					maximize: function() { return call('window.maximize'); },
					setFullscreen: function(on) { return call('window.setFullscreen', { on: !!on }); },
					close: function() { return call('window.close'); },
					isMaximized: function() { return call('window.isMaximized'); },
					openDirectory: function() { return call('fs.openDirectory'); },
					exists: function(path) { return call('fs.exists', { path: String(path || '') }); },
					connect: function(request) { return call('client.connect', request || {}); },
					getVersion: function() { return call('app.getVersion'); },
					getDeviceId: function() { return call('app.getDeviceId'); },
					detectGtaPath: function() { return call('gta.detectPath'); },
					getPath: function(name) { return call('app.getPath', { name: String(name || '') }); },
					selfRepair: function() { return call('app.selfRepair'); },
					onProgress: noEvents,
					onDeepLink: noEvents,
					onConnectStatus: noEvents
				};
			})();
		)JS", nullptr);
	}

	void OnContextCreated(CefRefPtr<CefBrowser> browser, CefRefPtr<CefFrame> frame,
		CefRefPtr<CefV8Context> context) override
	{
		if (router_) router_->OnContextCreated(browser, frame, context);
	}

	void OnContextReleased(CefRefPtr<CefBrowser> browser, CefRefPtr<CefFrame> frame,
		CefRefPtr<CefV8Context> context) override
	{
		if (router_) router_->OnContextReleased(browser, frame, context);
	}

	bool OnProcessMessageReceived(CefRefPtr<CefBrowser> browser, CefRefPtr<CefFrame> frame,
		CefProcessId sourceProcess, CefRefPtr<CefProcessMessage> message) override
	{
		return router_ && router_->OnProcessMessageReceived(browser, frame, sourceProcess, message);
	}

private:
	CefRefPtr<CefMessageRouterRendererSide> router_;
	IMPLEMENT_REFCOUNTING(LauncherRenderProcessHandler);
};

class LauncherApp final : public CefApp, public CefBrowserProcessHandler
{
public:
	LauncherApp(HWND parent, CefRefPtr<LauncherClient> client, std::wstring url)
		: parent_(parent), client_(std::move(client)), url_(std::move(url))
	{
		renderProcessHandler_ = new LauncherRenderProcessHandler();
	}

	CefRefPtr<CefBrowserProcessHandler> GetBrowserProcessHandler() override { return this; }
	CefRefPtr<CefRenderProcessHandler> GetRenderProcessHandler() override { return renderProcessHandler_; }

	void OnBeforeChildProcessLaunch(CefRefPtr<CefCommandLine> commandLine) override
	{
		// CitizenFX's helper entry point must branch back into CEF before its
		// normal game/subprocess initialization runs.
		commandLine->AppendSwitch("gtmp-cef-subprocess");
	}

	void OnContextInitialized() override
	{
		AppendNativeUiDiagnostic("OnContextInitialized");
		if (!IsWindow(parent_))
		{
			AppendNativeUiDiagnostic("OnContextInitialized parent window is invalid");
			return;
		}
		if (!client_ || !client_->InitializeMessageRouter())
		{
			AppendNativeUiDiagnostic("Message router initialization failed");
			MessageBoxW(parent_, L"Could not initialize the native CEF message router.", L"GTMP Native Launcher", MB_OK | MB_ICONERROR);
			PostMessageW(parent_, WM_CLOSE, 0, 0);
			return;
		}

		RECT bounds{};
		GetClientRect(parent_, &bounds);
		CefWindowInfo windowInfo;
		const CefRect browserBounds(
			0, 0,
			static_cast<int>(bounds.right - bounds.left),
			static_cast<int>(bounds.bottom - bounds.top));
		windowInfo.SetAsChild(parent_, browserBounds);

		CefBrowserSettings browserSettings;
		CefString(&browserSettings.default_encoding).FromASCII("UTF-8");
		AppendNativeUiDiagnostic("CreateBrowser url=" + WideToUtf8(url_));
		if (!CefBrowserHost::CreateBrowser(windowInfo, client_, url_, browserSettings, nullptr, nullptr))
		{
			AppendNativeUiDiagnostic("CefBrowserHost::CreateBrowser returned false");
			MessageBoxW(parent_, L"The native browser view could not be created.", L"GTMP", MB_OK | MB_ICONERROR);
			PostMessageW(parent_, WM_CLOSE, 0, 0);
		}
		else
		{
			AppendNativeUiDiagnostic("CefBrowserHost::CreateBrowser accepted");
		}
	}

private:
	HWND parent_;
	CefRefPtr<LauncherClient> client_;
	std::wstring url_;
	CefRefPtr<LauncherRenderProcessHandler> renderProcessHandler_;
	IMPLEMENT_REFCOUNTING(LauncherApp);
};

void ResizeBrowser()
{
	if (!g_client) return;
	const HWND browserWindow = g_client->GetBrowserWindow();
	if (!browserWindow || !IsWindow(browserWindow)) return;
	RECT bounds{};
	GetClientRect(g_mainWindow, &bounds);
	SetWindowPos(browserWindow, nullptr, 0, 0, bounds.right - bounds.left, bounds.bottom - bounds.top,
		SWP_NOZORDER | SWP_NOACTIVATE | SWP_SHOWWINDOW);
}

LRESULT CALLBACK LauncherWindowProc(HWND window, UINT message, WPARAM wParam, LPARAM lParam)
{
	switch (message)
	{
	case WM_SIZE:
		ResizeBrowser();
		return 0;
	case WM_GETMINMAXINFO:
		if (auto info = reinterpret_cast<MINMAXINFO*>(lParam))
		{
			info->ptMinTrackSize.x = 900;
			info->ptMinTrackSize.y = 600;
		}
		return 0;
	case WM_GTMP_BROWSER_READY:
		ResizeBrowser();
		return 0;
	case WM_GTMP_BROWSER_CLOSED:
		g_client = nullptr;
		DestroyWindow(window);
		return 0;
	case WM_CLOSE:
		if (g_client && g_client->GetBrowser())
		{
			g_client->CloseBrowser();
			return 0;
		}
		DestroyWindow(window);
		return 0;
	case WM_DESTROY:
		g_mainWindow = nullptr;
		if (g_cefInitialized) CefQuitMessageLoop();
		PostQuitMessage(0);
		return 0;
	default:
		return DefWindowProcW(window, message, wParam, lParam);
	}
}

bool RegisterLauncherWindowClass()
{
	WNDCLASSEXW windowClass{};
	windowClass.cbSize = sizeof(windowClass);
	windowClass.style = CS_HREDRAW | CS_VREDRAW;
	windowClass.lpfnWndProc = LauncherWindowProc;
	windowClass.hInstance = GetModuleHandleW(nullptr);
	windowClass.hCursor = LoadCursorW(nullptr, IDC_ARROW);
	windowClass.hIcon = LoadIconW(windowClass.hInstance, MAKEINTRESOURCEW(1));
	if (!windowClass.hIcon) windowClass.hIcon = LoadIconW(nullptr, IDI_APPLICATION);
	windowClass.hbrBackground = reinterpret_cast<HBRUSH>(COLOR_WINDOW + 1);
	windowClass.lpszClassName = WINDOW_CLASS_NAME;
	windowClass.hIconSm = windowClass.hIcon;
	return RegisterClassExW(&windowClass) != 0 || GetLastError() == ERROR_CLASS_ALREADY_EXISTS;
}

void ShowLauncherError(const std::wstring& message)
{
	MessageBoxW(nullptr, message.c_str(), L"GTMP Native Launcher", MB_OK | MB_ICONERROR);
}

bool LoadCefRuntime(const std::filesystem::path& binDirectory)
{
	SetDllDirectoryW(binDirectory.c_str());
	LoadLibraryW(L"bluetoothapis.dll");

	const std::filesystem::path required[] = {
		binDirectory / L"chrome_elf.dll",
		binDirectory / L"libEGL.dll",
		binDirectory / L"libGLESv2.dll",
		binDirectory / L"libcef.dll",
	};
	for (const auto& library : required)
	{
		if (!FileExists(library) || !LoadLibraryW(library.c_str())) return false;
	}

	__HrLoadAllImportsForDll("libcef.dll");
	return true;
}

} // namespace

extern "C" __declspec(dllexport) int WINAPI GTMPLauncherUI_Run()
{
	const std::filesystem::path root = ModuleDirectory();
	if (root.empty())
	{
		ShowLauncherError(L"Could not resolve the GTMP installation directory.");
		return ERROR_PATH_NOT_FOUND;
	}

	const auto binDirectory = root / L"bin";
	const auto cefDirectory = binDirectory / L"cef";
	const auto subprocess = root / L"GTMP_SubProcess_chrome.bin";
	const auto uiDirectory = root / L"GTMP.app" / L"launcher-ui";
	const auto uiIndex = uiDirectory / L"index.html";
	const bool uiAvailable = FileExists(uiIndex);

	if (!FileExists(subprocess))
	{
		ShowLauncherError(L"GTMP_SubProcess_chrome.bin is missing from the native-client folder.");
		return ERROR_FILE_NOT_FOUND;
	}
	if (!LoadCefRuntime(binDirectory))
	{
		ShowLauncherError(L"The CEF runtime could not be loaded from the native client's bin folder.");
		return ERROR_MOD_NOT_FOUND;
	}

	const std::wstring url = uiAvailable ? FileUrl(uiIndex) : L"about:blank";
	std::wstring allowedPrefix;
	if (uiAvailable && !url.empty())
	{
		const auto lastSlash = url.find_last_of(L'/');
		if (lastSlash != std::wstring::npos) allowedPrefix = url.substr(0, lastSlash + 1);
	}
	if (uiAvailable && (url.empty() || allowedPrefix.empty()))
	{
		ShowLauncherError(L"Could not create a file URL for the staged GTMP UI.");
		return ERROR_INVALID_NAME;
	}

	AppendNativeUiDiagnostic(
		"Launch root=" + WideToUtf8(root.wstring())
		+ " ui_available=" + std::string(uiAvailable ? "1" : "0")
		+ " ui_index=" + WideToUtf8(uiIndex.wstring())
		+ " url=" + WideToUtf8(url)
		+ " subprocess=" + WideToUtf8(subprocess.wstring()));

	CefMainArgs mainArgs(GetModuleHandleW(nullptr));
	CefRefPtr<LauncherApp> app = new LauncherApp(nullptr, nullptr, url);

	// CEF must be entered from the helper personality for renderer/GPU subprocesses.
	const int subprocessExitCode = CefExecuteProcess(mainArgs, app, nullptr);
	if (subprocessExitCode >= 0) return subprocessExitCode;

	const wchar_t* commandLine = GetCommandLineW();
	if (wcsstr(commandLine, L"--gtmp-cef-subprocess") != nullptr)
	{
		OutputDebugStringW(L"GTMP native UI subprocess was not recognized by CEF.\n");
		return ERROR_INVALID_FUNCTION;
	}

	const HRESULT comResult = CoInitializeEx(nullptr, COINIT_APARTMENTTHREADED);
	const bool uninitializeCom = SUCCEEDED(comResult);
	if (FAILED(comResult) && comResult != RPC_E_CHANGED_MODE)
	{
		ShowLauncherError(L"Could not initialize COM for the native launcher window.");
		return HRESULT_CODE(comResult);
	}

	const std::wstring userData = EnsureUserDataDirectory();
	if (userData.empty())
	{
		if (uninitializeCom) CoUninitialize();
		ShowLauncherError(L"Could not create GTMP's local application-data folder.");
		return ERROR_PATH_NOT_FOUND;
	}

	if (!RegisterLauncherWindowClass())
	{
		if (uninitializeCom) CoUninitialize();
		ShowLauncherError(L"Could not register the native launcher window class.");
		return ERROR_CLASS_ALREADY_EXISTS;
	}

	g_mainWindow = CreateWindowExW(0, WINDOW_CLASS_NAME, L"GTMP Native Launcher",
		WS_POPUP | WS_THICKFRAME | WS_MINIMIZEBOX | WS_MAXIMIZEBOX | WS_SYSMENU,
		CW_USEDEFAULT, CW_USEDEFAULT, 1280, 820,
		nullptr, nullptr, GetModuleHandleW(nullptr), nullptr);
	if (!g_mainWindow)
	{
		if (uninitializeCom) CoUninitialize();
		ShowLauncherError(L"Could not create the native launcher window.");
		return GetLastError();
	}

	CefRefPtr<LauncherClient> client = new LauncherClient(g_mainWindow, allowedPrefix, uiAvailable);
	g_client = client;
	app = new LauncherApp(g_mainWindow, client, url);

	CefSettings settings;
	settings.no_sandbox = true;
	settings.multi_threaded_message_loop = false;
	settings.log_severity = LOGSEVERITY_DEFAULT;
	CefString(&settings.browser_subprocess_path).FromWString(subprocess.wstring());
	CefString(&settings.resources_dir_path).FromWString(cefDirectory.wstring());
	CefString(&settings.locales_dir_path).FromWString(cefDirectory.wstring());
	CefString(&settings.cache_path).FromWString((std::filesystem::path(userData) / L"launcher-cef-cache").wstring());
	CefString(&settings.log_file).FromWString((std::filesystem::path(userData) / L"launcher-cef.log").wstring());
	CefString(&settings.locale).FromASCII("en-US");
	settings.persist_session_cookies = true;

	AppendNativeUiDiagnostic("CefInitialize starting");
	if (!CefInitialize(mainArgs, settings, app, nullptr))
	{
		AppendNativeUiDiagnostic("CefInitialize returned false");
		g_client = nullptr;
		client = nullptr;
		app = nullptr;
		DestroyWindow(g_mainWindow);
		g_mainWindow = nullptr;
		if (uninitializeCom) CoUninitialize();
		ShowLauncherError(L"CEF initialization failed. Check GTMP's bin\\cef files and launcher-cef.log.");
		return ERROR_DLL_INIT_FAILED;
	}
	g_cefInitialized = true;
	AppendNativeUiDiagnostic("CefInitialize succeeded");

	ShowWindow(g_mainWindow, SW_SHOW);
	UpdateWindow(g_mainWindow);
	CefRunMessageLoop();
	g_client = nullptr;
	client = nullptr;
	app = nullptr;
	CefShutdown();
	g_cefInitialized = false;

	g_mainWindow = nullptr;
	if (uninitializeCom) CoUninitialize();
	return 0;
}

#endif // GTMP_NATIVE_UI_PLUGIN
