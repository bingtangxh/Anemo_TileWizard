// 有关“空白”模板的简介，请参阅以下文档:
// http://go.microsoft.com/fwlink/?LinkID=392286

var currentWallpaperIndex = 0; // 当前显示的图片索引
var images = []; // 存储所有图片元素
var imageData = []; // 存储所有图片数据

(function () {
    "use strict";
    var background = Windows.ApplicationModel.Background;
    var savedSelectedStyle = Windows.Storage.ApplicationData.current.localSettings.values["selectedStyle"];

    var app = WinJS.Application;
    var activation = Windows.ApplicationModel.Activation;
    
    app.onactivated = function (args) {
        const errors = document.getElementById("errors");
        errors.textContent = '';
        const shapes = document.getElementById("shapes");
        shapes.textContent = '';
        if (!isPhoneMode) { registerTileUpdateTask(); }
        var taskShape = '';
        if (args.detail.kind === activation.ActivationKind.launch || !isPhoneMode) {
            if (args.detail.previousExecutionState == activation.ApplicationExecutionState.suspended) {
                taskShape += '上次关闭原因： suspended\n';
                // TODO: 挂起状态
            } else if (args.detail.previousExecutionState == activation.ApplicationExecutionState.running) {
                taskShape += '上次关闭原因： running\n';
                // TODO: 正在运行（见的不多，正在运行怎么会再激活呢）

            } else if (args.detail.previousExecutionState == activation.ApplicationExecutionState.closedByUser) {
                taskShape += '上次关闭原因： closedByUser\n';
                // TODO:  被用户关闭

            } else if (args.detail.previousExecutionState == activation.ApplicationExecutionState.notRunning) {
                taskShape += '上次关闭原因： notRunning\n';
                // TODO: 应用从未运行过（首次启动）

            } else if (args.detail.previousExecutionState == activation.ApplicationExecutionState.terminated) {
                taskShape += '上次关闭原因： terminated\n';
                // TODO: 此应用程序已挂起，而且还终止了。
                // 若要创造顺畅的用户体验，请在此处还原应用程序状态，使应用似乎永不停止运行。

            } else {
                // 一般不会来到这里
                return;
            }

            //app.onsettings = function (e) {
            //    e.detail.applicationcommands = {
            //        "options": { href: "/options.html", title: "选项 Options" }
            //    };
            //    WinJS.UI.SettingsFlyout.populateSettings(e);
            //};
 
            getTile();
            if (!isPhoneMode) {
                
                var isWallpaperSubmissionEnabled_CheckBox = document.getElementById("isWallpaperSubmissionEnabled_CheckBox");
                isWallpaperSubmissionEnabled_CheckBox.checked = Windows.Storage.ApplicationData.current.localSettings.values["isWallpaperSubmissionEnabled"] || !Windows.Storage.ApplicationData.current.localSettings.values["isItNotBeRunFirstTime"];
                // 这个需要在第一次运行时默认勾选
                isWallpaperSubmissionEnabled_CheckBox.addEventListener("change", function (e) {
                    Windows.Storage.ApplicationData.current.localSettings.values["isWallpaperSubmissionEnabled"] = isWallpaperSubmissionEnabled_CheckBox.checked;
                });
                var switchtoPrevWallpaperAfterDownload_CheckBox = document.getElementById("switchtoPrevWallpaperAfterDownload_CheckBox");
                switchtoPrevWallpaperAfterDownload_CheckBox.checked = Windows.Storage.ApplicationData.current.localSettings.values["switchtoPrevWallpaperAfterDownload"] || !Windows.Storage.ApplicationData.current.localSettings.values["isItNotBeRunFirstTime"];
                // 这个也需要在第一次运行的时候默认勾选
                switchtoPrevWallpaperAfterDownload_CheckBox.addEventListener("change", function (e) {
                    Windows.Storage.ApplicationData.current.localSettings.values["switchtoPrevWallpaperAfterDownload"] = switchtoPrevWallpaperAfterDownload_CheckBox.checked;
                });
                var autoUpdateWallpaperIntheBackground_CheckBox = document.getElementById("autoUpdateWallpaperIntheBackground_CheckBox");
                autoUpdateWallpaperIntheBackground_CheckBox.checked = Windows.Storage.ApplicationData.current.localSettings.values["autoUpdateWallpaperIntheBackground"];
                // 这个不需要在第一次运行的时候默认勾选
                autoUpdateWallpaperIntheBackground_CheckBox.addEventListener("change", function (e) {
                    Windows.Storage.ApplicationData.current.localSettings.values["autoUpdateWallpaperIntheBackground"] = autoUpdateWallpaperIntheBackground_CheckBox.checked;
                });
                checkTileUpdateTaskRegistered();
            }
            var isDescriptionCopyEnabledWhileSwitchingWallpaper_CheckBox = document.getElementById("isDescriptionCopyEnabledWhileSwitchingWallpaper_CheckBox");
            isDescriptionCopyEnabledWhileSwitchingWallpaper_CheckBox.checked = Windows.Storage.ApplicationData.current.localSettings.values["isDescriptionCopyEnabledWhileSwitchingWallpaper"] || !Windows.Storage.ApplicationData.current.localSettings.values["isItNotBeRunFirstTime"];
            // 这个也需要在第一次运行时默认勾选
            isDescriptionCopyEnabledWhileSwitchingWallpaper_CheckBox.addEventListener("change", function (e) {
                Windows.Storage.ApplicationData.current.localSettings.values["isDescriptionCopyEnabledWhileSwitchingWallpaper"] = isDescriptionCopyEnabledWhileSwitchingWallpaper_CheckBox.checked;
            });
            if (!Windows.Storage.ApplicationData.current.localSettings.values["isItNotBeRunFirstTime"]) {
                if (!isPhoneMode) {
                    isWallpaperSubmissionEnabled_CheckBox.checked = Windows.Storage.ApplicationData.current.localSettings.values["isWallpaperSubmissionEnabled"] = true;
                    switchtoPrevWallpaperAfterDownload_CheckBox.checked = Windows.Storage.ApplicationData.current.localSettings.values["switchtoPrevWallpaperAfterDownload"] = true;
                }
                Windows.Storage.ApplicationData.current.localSettings.values["isDescriptionCopyEnabledWhileSwitchingWallpaper"] = true;
                // 这上面的设置为 true 是因为上面的 !isItNotBeRunFirstTime 只设置了 UI 层面为 true ，还没有修改保存的设置值为 true，下面这个就是将 isItNotBeRunFirstTime 变为 true，以后想变为 false 只能卸载重装该软件
                Windows.Storage.ApplicationData.current.localSettings.values["isItNotBeRunFirstTime"] = true;
            }
            getBingWallpaper();
            // copyDescription();

            saveandRestoreSelectedStyle();

            if (background.BackgroundExecutionManager.getAccessStatus() === background.BackgroundAccessStatus.denied) {
                taskShape += "本程序未被允许后台运行！\n";
            } else {
                taskShape += "本程序已被允许后台运行。\n";
            }
            if (!isPhoneMode) {
                // displayShape("step 的数值：" + Windows.Storage.ApplicationData.current.localSettings.values["step"]);
                // displayShape(taskShape);
                    displayLastBackgroundTaskRun();
            }
            args.setPromise(WinJS.UI.processAll());
        }
    };

    app.oncheckpoint = function (args) {
        // TODO: 即将挂起此应用程序。在此处保存
        //需要在挂起中保留的任何状态。您可以使用
        // WinJS.Application.sessionState 对象，该对象将在
        //挂起中自动保存和恢复。如果您需要在
        //挂起应用程序之前完成异步操作，请调用
        // args.setPromise()。
        var detailString0 = document.getElementById("tileDetail0").value;
        var detailString1 = document.getElementById("tileDetail1").value;
        var detailString2 = document.getElementById("tileDetail2").value;
        var detailString3 = document.getElementById("tileDetail3").value;
        var detailString4 = document.getElementById("tileDetail4").value;
        saveTile(detailString0, detailString1, detailString2, detailString3, detailString4);
    };

    app.start();
})();

function popup(message) {
    Windows.UI.Popups.MessageDialog(message).showAsync();
}

function updateBadge(str) {
    var badgeTemplate = Windows.UI.Notifications.BadgeUpdateManager.getTemplateContent(
        Windows.UI.Notifications.BadgeTemplateType.badgeNumber
    );
    var badgeElement = badgeTemplate.selectSingleNode("/badge");
    badgeElement.setAttribute("value", str);
    var badgeNotification = new Windows.UI.Notifications.BadgeNotification(badgeTemplate);
    Windows.UI.Notifications.BadgeUpdateManager.createBadgeUpdaterForApplication().update(badgeNotification);
}

function getTile() {
    document.getElementById("tileDetail0").value = Windows.Storage.ApplicationData.current.localSettings.values["currentTileText0"] || '';
    document.getElementById("tileDetail1").value = Windows.Storage.ApplicationData.current.localSettings.values["currentTileText1"] || '';
    document.getElementById("tileDetail2").value = Windows.Storage.ApplicationData.current.localSettings.values["currentTileText2"] || '';
    document.getElementById("tileDetail3").value = Windows.Storage.ApplicationData.current.localSettings.values["currentTileText3"] || '';
    document.getElementById("tileDetail4").value = Windows.Storage.ApplicationData.current.localSettings.values["currentTileText4"] || '';
}

function updateTile(type) {

    var detailString0 = document.getElementById("tileDetail0").value;
    var detailString1 = document.getElementById("tileDetail1").value;
    var detailString2 = document.getElementById("tileDetail2").value;
    var detailString3 = document.getElementById("tileDetail3").value;
    var detailString4 = document.getElementById("tileDetail4").value;

    setTile(type, detailString0, detailString1, detailString2, detailString3, detailString4);

    popup("设置好了，现在锁屏看看效果吧！\n温馨提示：请先在“设置”中设置本程序为显示详细状态的应用，还需要允许本程序后台运行。\nUpdate tile done. You need also allow me running background and show details on lock screen.");
}

function setTile(type, str0, str1, str2, str3, str4) {
    // 磁贴文本
    var tileTemplate = Windows.UI.Notifications.TileUpdateManager.getTemplateContent(
        Windows.UI.Notifications.TileTemplateType.tileWide310x150Text01
    );
    var tileTemplate1LineLarge = Windows.UI.Notifications.TileUpdateManager.getTemplateContent(
        Windows.UI.Notifications.TileTemplateType.tileWide310x150Text03
    );
    var tileTemplate1Line = Windows.UI.Notifications.TileUpdateManager.getTemplateContent(
        Windows.UI.Notifications.TileTemplateType.tileWide310x150Text04
    );
    var tileTemplate5Lines = Windows.UI.Notifications.TileUpdateManager.getTemplateContent(
            Windows.UI.Notifications.TileTemplateType.tileWide310x150Text05
        );
    var tileTemplate2Lines = Windows.UI.Notifications.TileUpdateManager.getTemplateContent(
            Windows.UI.Notifications.TileTemplateType.tileWide310x150Text09
        );

    var tileTextAttributes = tileTemplate.getElementsByTagName("text");
    tileTextAttributes[0].appendChild(tileTemplate.createTextNode(str0));
    tileTextAttributes[1].appendChild(tileTemplate.createTextNode(str1));
    tileTextAttributes[2].appendChild(tileTemplate.createTextNode(str2));
    tileTextAttributes[3].appendChild(tileTemplate.createTextNode(str3));
    tileTextAttributes[4].appendChild(tileTemplate.createTextNode(str4));

    var tileTextAttributes5Lines = tileTemplate5Lines.getElementsByTagName("text");
    tileTextAttributes5Lines[0].appendChild(tileTemplate5Lines.createTextNode(str0));
    tileTextAttributes5Lines[1].appendChild(tileTemplate5Lines.createTextNode(str1));
    tileTextAttributes5Lines[2].appendChild(tileTemplate5Lines.createTextNode(str2));
    tileTextAttributes5Lines[3].appendChild(tileTemplate5Lines.createTextNode(str3));
    tileTextAttributes5Lines[4].appendChild(tileTemplate5Lines.createTextNode(str4));

    var tileTextAttributes2Lines = tileTemplate2Lines.getElementsByTagName("text");
    tileTextAttributes2Lines[0].appendChild(tileTemplate2Lines.createTextNode(str0));
    tileTextAttributes2Lines[1].appendChild(tileTemplate2Lines.createTextNode(str1));

    var tileTextAttributes1LineLarge = tileTemplate1LineLarge.getElementsByTagName("text");
    tileTextAttributes1LineLarge[0].appendChild(tileTemplate1LineLarge.createTextNode(str0));

    var tileTextAttributes1Line = tileTemplate1Line.getElementsByTagName("text");
    tileTextAttributes1Line[0].appendChild(tileTemplate1Line.createTextNode(str0));


    // 创建磁贴通知并更新
    if (type === 1) {
        var tileNotification = new Windows.UI.Notifications.TileNotification(tileTemplate);
        Windows.UI.Notifications.TileUpdateManager.createTileUpdaterForApplication().update(tileNotification);
    } else if (type === 5) {
        var tileNotification = new Windows.UI.Notifications.TileNotification(tileTemplate5Lines);
        Windows.UI.Notifications.TileUpdateManager.createTileUpdaterForApplication().update(tileNotification);
    } else if (type === 9) {
        var tileNotification = new Windows.UI.Notifications.TileNotification(tileTemplate2Lines);
        Windows.UI.Notifications.TileUpdateManager.createTileUpdaterForApplication().update(tileNotification);
    } else if (type === 3) {
        var tileNotification = new Windows.UI.Notifications.TileNotification(tileTemplate1LineLarge);
        Windows.UI.Notifications.TileUpdateManager.createTileUpdaterForApplication().update(tileNotification);
    } else if (type === 4) {
        var tileNotification = new Windows.UI.Notifications.TileNotification(tileTemplate1Line);
        Windows.UI.Notifications.TileUpdateManager.createTileUpdaterForApplication().update(tileNotification);
    }

    saveTile(str0, str1, str2, str3, str4);
}

function saveTile(str0, str1, str2, str3, str4) {
    // 将磁贴内容存储到 localStorage
    Windows.Storage.ApplicationData.current.localSettings.values["currentTileText0"] = str0;
    Windows.Storage.ApplicationData.current.localSettings.values["currentTileText1"] = str1;
    Windows.Storage.ApplicationData.current.localSettings.values["currentTileText2"] = str2;
    Windows.Storage.ApplicationData.current.localSettings.values["currentTileText3"] = str3;
    Windows.Storage.ApplicationData.current.localSettings.values["currentTileText4"] = str4;
}

function eraseInputBox() {
    document.getElementById("shapes").textContent = "";
    document.getElementById("errors").textContent = "";
    document.getElementById("tileDetail0").value = "";
    document.getElementById("tileDetail1").value = "";
    document.getElementById("tileDetail2").value = "";
    document.getElementById("tileDetail3").value = "";
    document.getElementById("tileDetail4").value = "";
}

function about() {
    popup('Anemo LockWizard\n' +
'Copyright © 2025 BingtangXH\nSpecial Thanks to Zhilu \& Gxap\n' + 
'Porting to 移植到 6.2 AppModel x & 必应壁纸相关 Bing Wallpaper related are by Li_zip\n' +
'Call out appBar 唤出底栏 is by Angra\n' +
'Welcome 欢迎访问我的秘密基地 BingtangXH.moe')
    // 因为手机端用不了 Flyout ，只好弄成网页提醒了
}

function isTodayThursday() {
    return new Date().getDay() === 4; // 4代表星期四
}

// 保留诊断用的错误码，屏幕上只显示简短摘要。
function summarizeBingRequestError(error) {
    function read(name) {
        try { return error && error[name]; } catch (ignored) { return null; }
    }
    function shortText(value) {
        return String(value || "").replace(/\s+/g, " ").substring(0, 120);
    }
    var parts = [];
    var status = read("status");
    if (status !== undefined && status !== null) {
        parts.push(Number(status) === 0 ? "未取得 HTTP 响应" : "HTTP " + status + " " + shortText(read("statusText")));
    }
    var number = read("number");
    if (number !== undefined && number !== null && isFinite(Number(number))) {
        var code = "0x" + ("00000000" + (Number(number) >>> 0).toString(16).toUpperCase()).slice(-8);
        parts.push(code === "0x80072EFD" ? "无法连接服务器（" + code + "）" : "HRESULT: " + code);
    }
    var message = shortText(read("message") || (typeof error === "string" ? error : ""));
    if (message && message !== "Unknown runtime error") { parts.push(message); }
    return parts.join("；") || "请求失败，未提供错误码";
}

function formatBingRequestError(error, requestUrl) {
    var xhrError = error && error.bingXhrError;
    var nativeError = xhrError ? error.bingNativeError : error;
    var lines = [];
    if (xhrError) {
        lines.push("XHR：" + summarizeBingRequestError(xhrError) + "\nWinRT：" + summarizeBingRequestError(nativeError));
    } else {
        lines.push(summarizeBingRequestError(error));
    }
    if (nativeError && Number(nativeError.number) === -2147012867) {
        lines.push("请重试或切换网络，使用代理可能有助于改善。");
    } else if (xhrError || (error && error.status === 0)) {
        lines.push("请重试或检查网络、代理及系统时间。");
    }
    return lines.join("\n");
}

// 仅在 XHR 无可用 HTTP 响应时，用 WinRT HTTP 重试同一地址一次。
function requestBingMetadata(apiUrl) {
    var headers = {
        "Cache-Control": "no-cache",
        "Pragma": "no-cache",
        "If-Modified-Since": "Thu, 01 Jan 1970 00:00:00 GMT"
    };
    return WinJS.xhr({
        url: apiUrl,
        customRequestInitializer: function (xhr) { xhr.timeout = 20000; },
        headers: headers
    }).then(null, function (xhrError) {
        if (!xhrError || xhrError.status !== 0) { throw xhrError; }
        var client;
        var response;
        var operation;
        function close() {
            if (response) { response.close(); }
            if (client) { client.close(); }
        }
        try {
            client = new Windows.Web.Http.HttpClient();
            for (var name in headers) {
                if (headers.hasOwnProperty(name)) {
                    client.defaultRequestHeaders.tryAppendWithoutValidation(name, headers[name]);
                }
            }
            operation = client.getAsync(new Windows.Foundation.Uri(apiUrl)).then(function (result) {
                response = result;
                return response.content.readAsStringAsync().then(function (body) {
                    var resultData = {
                        status: Number(response.statusCode),
                        statusText: response.reasonPhrase,
                        responseText: body
                    };
                    if (!response.isSuccessStatusCode) { throw resultData; }
                    return resultData;
                });
            });
        } catch (error) {
            close();
            throw { bingXhrError: xhrError, bingNativeError: error };
        }
        return WinJS.Promise.timeout(20000, operation).then(function (result) {
            close();
            displayShape("XHR 未取得 HTTP 响应，已通过 WinRT HttpClient 获取壁纸信息。");
            return result;
        }, function (error) {
            close();
            throw { bingXhrError: xhrError, bingNativeError: error };
        });
    });
}

// 获取当天所有Bing壁纸的函数
function getBingWallpaper() {
    // 首先检查网络状态
    var connectionProfile = Windows.Networking.Connectivity.NetworkInformation.getInternetConnectionProfile();

    if (connectionProfile && connectionProfile.getNetworkConnectivityLevel() ===
        Windows.Networking.Connectivity.NetworkConnectivityLevel.internetAccess) {
        // 有网络连接，尝试获取Bing壁纸
        // var useEnglishDescription_CheckBox = document.getElementById("useEnglishDescription_CheckBox");
        var apiUrl;
        apiUrl = 'https://www.bing.com/HPImageArchive.aspx?format=js&idx=0&n=8&mkt=en-US';
        apiUrl += '&_ts=' + Date.now();
        // 使用传统的Promise错误处理方式
        return requestBingMetadata(apiUrl).then(
            function (response) {
                try {
                    var data = JSON.parse(response.responseText);
                    if (data.images && data.images.length > 0) {
                        imageData = data.images;
                        useLocalImage = false;
                        changeBackground(currentWallpaperIndex);
                        document.getElementById('prev-button').disabled = false;
                        document.getElementById('next-button').disabled = false;
                        document.getElementById('openinBrowserButton').disabled = false;
                        document.getElementById('downloadButton').disabled = false;
                        if (Windows.Storage.ApplicationData.current.localSettings.values["isDescriptionCopyEnabledWhileSwitchingWallpaper"]) {
                            copyDescription();
                        }
                        return;
                    }
                } catch (e) {
                    console.error('解析Bing数据失败:', e);
                    useLocalImage = true;
                    useLocalBackground();
                    displayError('解析数据失败，已经调用默认的背景，无法设置为锁屏壁纸，也不能复制描述。\nAnalyzing data from Bing failed.');
                }
            },
            function (error) { // 这是Promise的reject处理函数
                console.error('获取Bing壁纸失败:', error);
                displayError(formatBingRequestError(error, apiUrl));
                useLocalImage = true;
                useLocalBackground();
            }
        );
        
    } else {
        // 无网络连接，直接使用本地图片
        displayError('没有互联网连接，已经调用默认的背景，无法设置为锁屏壁纸，也不能复制描述。\nSeems like there is no Internet connection, obtaining wallpaper failed.');
        console.log('无网络连接，使用本地图片');
        useLocalImage = true;
        useLocalBackground();
    }
}

// 这个函数在获取失败时被调用
function useLocalBackground() {
    document.getElementById('background-container').style.backgroundImage =
        'url("images/PNG5231.png")';
    document.getElementById('prev-button').disabled = true;
    document.getElementById('next-button').disabled = true;
    document.getElementById('openinBrowserButton').disabled = true;
    document.getElementById('downloadButton').disabled = true;
    if (isPhoneMode === false) {
        document.getElementById('wallpaper-info').style.display = 'block';
        document.getElementById('wallpaper-copyright').textContent = '无网络连接\n No Internet Connection.';
        document.getElementById('current-wallpaper-index').textContent = '0/0';
    }

}

// 切换背景图片
function changeBackground(index) {
    if (imageData.length > 0 && index >= 0 && index < imageData.length) {
        var imageUrl = 'https://www.bing.com' + imageData[index].url;
        document.getElementById('background-container').style.backgroundImage =
            'url("' + imageUrl + '")';
        if (isPhoneMode === false) {
            document.getElementById('current-wallpaper-index').textContent = (imageData.length - index) + '/' + imageData.length;
            showWallpaperInfo(index);
        }
    } else {
        displayError('imageData.length 为 0 或 index 已经超出边界');
        return;
    }
}

// 切换图片的函数 （似乎用不到）
function showImage(index) {
    if (index < 0 || index >= images.length) {
        displayError('index 已经超出边界');
        return;
    }

    // 隐藏当前图片
    images[currentWallpaperIndex].classList.remove('active');

    // 更新索引并显示新图片
    currentWallpaperIndex = index;
    images[currentWallpaperIndex].classList.add('active');
}

// 设置动态磁贴的函数 （似乎用不到）
function setTileNotification() {
    if (imageData.length === 0) {
        displayError('imageData.length 为 0');
    }

    // 获取磁贴管理器
    var tileManager = Windows.UI.Notifications.TileUpdateManager;
    var tileTemplate = tileManager.getTemplateContent(Windows.UI.Notifications.TileTemplateType.tileWideImage);

    // 设置磁贴内容
    var imageElements = tileTemplate.getElementsByTagName("image");
    imageElements[0].setAttribute("src", 'https://www.bing.com' + imageData[currentWallpaperIndex].url);

    // 创建磁贴通知
    var tileNotification = new Windows.UI.Notifications.TileNotification(tileTemplate);

    // 更新磁贴
    tileManager.createTileUpdaterForApplication().update(tileNotification);

    // 循环更新磁贴
    /*var interval = 5000; // 5秒切换一次
    setInterval(function () {
        currentWallpaperIndex = (currentWallpaperIndex + 1) % imageData.length;
        imageElements[0].setAttribute("src", 'https://www.bing.com' + imageData[currentWallpaperIndex].url);
        tileManager.createTileUpdaterForApplication().update(tileNotification);
    }, interval);*/
}

function downloadImageToLocal(imageUrl) {
    return WinJS.xhr({ url: imageUrl, responseType: 'blob' })
        .then(function (response) {
            // 将 Blob 转换为文件
            var blob = response.response;
            return Windows.Storage.ApplicationData.current.temporaryFolder.createFileAsync('lockScreenImage.jpg', Windows.Storage.CreationCollisionOption.replaceExisting)
                .then(function (file) {
                    return file.openAsync(Windows.Storage.FileAccessMode.readWrite)
                        .then(function (stream) {
                            var inputStream = blob.msDetachStream();
                            return Windows.Storage.Streams.RandomAccessStream.copyAsync(inputStream, stream)
                                .then(function () {
                                    return stream.flushAsync();
                                })
                                .then(function () {
                                    stream.close();
                                    return file;
                                });
                        });
                });
        });
}

function downloadImageToLocal_new(imageUrl) {
    return WinJS.xhr({ url: imageUrl, responseType: 'blob' })
        .then(function (response) {
            try {
                var blob = response.response;

                return Windows.Storage.ApplicationData.current.temporaryFolder
                    .createFileAsync('lockScreenImage.jpg', Windows.Storage.CreationCollisionOption.replaceExisting)
                    .then(function (file) {
                        return file.openAsync(Windows.Storage.FileAccessMode.readWrite)
                            .then(function (stream) {
                                var inputStream = blob.msDetachStream();

                                return Windows.Storage.Streams.RandomAccessStream.copyAsync(inputStream, stream)
                                    .then(function () {
                                        return stream.flushAsync();
                                    })
                                    .then(function () {
                                        stream.close();
                                        return file;
                                    });
                            });
                    });
            } catch (err) {
                console.error("处理图片保存逻辑时发生异常:", err);
                displayError("处理图片保存逻辑时发生异常:" + err);
                return WinJS.Promise.wrapError(err); // 或 return Promise.reject(err) 在更现代环境下
            }
        },
        function (xhrError) {
            console.error("图片下载失败:", xhrError);
            displayError("图片下载失败:" + xhrError);
            return WinJS.Promise.wrapError(xhrError);
        });
}

function saveImagetoLocal(targetWallpaperIndex) {
    if (imageData.length === 0) {
        displayError('imageData.length 为 0');
        return;
    }
    var imageUrl = 'https://www.bing.com' + imageData[targetWallpaperIndex].url;
    // displayShape(imageUrl + '\n' + targetWallpaperIndex);
    // var filename = getNowFormatDate() + '-' + targetWallpaperIndex + '.jpg';
    var filename = imageData[targetWallpaperIndex].enddate + '.jpg';
    downloadImageToLocal(imageUrl).then(function (file) {
        return saveFileToPicturesLibrary(file, "BingWallpaperImages", filename);
    }).then(function (copiedFile) {
        displayShape(filename + " 已保存到图片库");
    });
    if (Windows.Storage.ApplicationData.current.localSettings.values["switchtoPrevWallpaperAfterDownload_CheckBox"]) {
        prevWallpaper();
    }

}

function saveFileToPicturesLibrary(file, folderName, targetFileName) {
    var picturesFolder = Windows.Storage.KnownFolders.picturesLibrary;
    return picturesFolder.createFolderAsync(folderName, Windows.Storage.CreationCollisionOption.openIfExists)
        .then(function (targetFolder) {
            return file.copyAsync(targetFolder, targetFileName, Windows.Storage.NameCollisionOption.replaceExisting);
        });
}

function getNowFormatDate() {
    let date = new Date(),
    year = date.getFullYear(), // 获取完整的年份(4位)
    month = date.getMonth() + 1, // 获取当前月份(0-11,0代表1月)
    strDate = date.getDate(); // 获取当前日(1-31)
    if (month < 10) month = '0' + month; // 如果月份是个位数，在前面补0
    if (strDate < 10) strDate = '0' + strDate; // 如果日是个位数，在前面补0
    return year + '-' + month + '-' + strDate;
}

function saveToPicturesLibrary(blob, filename) {
    var pictures = Windows.Storage.KnownFolders.picturesLibrary;
    return pictures.createFileAsync(filename, Windows.Storage.CreationCollisionOption.replaceExisting)
        .then(function (file) {
            return file.openAsync(Windows.Storage.FileAccessMode.readWrite)
                .then(function (stream) {
                    var inputStream = blob.msDetachStream();
                    return Windows.Storage.Streams.RandomAccessStream.copyAsync(inputStream, stream)
                        .then(function () {
                            return stream.flushAsync();
                        })
                        .then(function () {
                            stream.close();
                            return file;
                        });
                });
        });
}

// 明天的壁纸
function nextWallpaper() {
    currentWallpaperIndex = (currentWallpaperIndex - 1 + imageData.length) % imageData.length;
    changeBackground(currentWallpaperIndex);
    var isDescriptionCopyEnabledWhileSwitchingWallpaper_CheckBox = document.getElementById("isDescriptionCopyEnabledWhileSwitchingWallpaper_CheckBox");
    if (isDescriptionCopyEnabledWhileSwitchingWallpaper_CheckBox.checked) {
        //document.getElementById("tileDetail0").value = imageData[currentWallpaperIndex].title || '';
        //document.getElementById("tileDetail1").value = imageData[currentWallpaperIndex].copyright || '';
        copyDescription();
    }
}

// 昨天的壁纸
function prevWallpaper() {
    currentWallpaperIndex = (currentWallpaperIndex + 1) % imageData.length;
    changeBackground(currentWallpaperIndex);
    var isDescriptionCopyEnabledWhileSwitchingWallpaper_CheckBox = document.getElementById("isDescriptionCopyEnabledWhileSwitchingWallpaper_CheckBox");
    if (isDescriptionCopyEnabledWhileSwitchingWallpaper_CheckBox.checked) {
        //document.getElementById("tileDetail0").value = imageData[currentWallpaperIndex].title || '';
        //document.getElementById("tileDetail1").value = imageData[currentWallpaperIndex].copyright || '';
        copyDescription();
    }
}

function copyDescription() {
    if (imageData.length === 0) {
        // popup('imageData.length 为 0');
        return;
    }
    document.getElementById("tileDetail0").value = imageData[currentWallpaperIndex].title || '';
    document.getElementById("tileDetail1").value = imageData[currentWallpaperIndex].copyright || '';
}

function displayError(str) {
    const errors=document.getElementById("errors");
    errors.textContent = str + '\n' +errors.textContent;
}

function displayLastBackgroundTaskRun() {
    var settings = Windows.Storage.ApplicationData.current.localSettings.values;
    if (!settings["lastRun"]) {
        displayShape("尚无后台任务运行记录。\n");
        return;
    }
    var status = settings["lastBackgroundUpdateStatus"];
    var statusText;
    switch (status) {
        case "Succeeded": statusText = "成功"; break;
        case "Failed": statusText = "失败"; break;
        case "Canceled": statusText = "已被系统取消"; break;
        case "Skipped": statusText = "已跳过自动更新（后台自动更新开关未开启）"; break;
        case "Running": statusText = "运行中，或上次任务中断后未能记录结果"; break;
        default: statusText = "未知（旧版本未记录状态）"; break;
    }
    var message = "上次后台任务触发时间：" + settings["lastRun"] + '\n' +
        "上次后台任务状态：" + statusText + '\n';
    if (settings["lastBackgroundUpdateCompletedAt"]) {
        message += "上次后台任务结束时间：" + settings["lastBackgroundUpdateCompletedAt"] + '\n';
    }
    if (settings["lastBackgroundUpdateError"]) {
        message += "后台任务错误：" + settings["lastBackgroundUpdateError"] + '\n';
    }
    // displayShape(message);
}

function displayShape(str) {
    if (true) {
        const shapes = document.getElementById("shapes");
        shapes.textContent = str + '\n' + shapes.textContent;
    }
}

function sleep(sleepTime) {
    for (var start = new Date; new Date - start <= sleepTime;) { }
}
