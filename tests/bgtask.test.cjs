const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const test = require('node:test');
const source = fs.readFileSync('Anemo_TileWizard/Anemo_TileWizard.Windows/js/bgtask.js', 'utf8');

// Model the WinRT boundary; device integration still requires Windows 8.1/WinJS.
async function run(values, options = {}) {
    const events = [];
    const settings = { currentTileText2: 'saved third line', ...values };
    let cancel;
    let resolveClosed;
    const closed = new Promise(resolve => { resolveClosed = resolve; });
    const image = { title: 'Title & <text>', copyright: 'Description', url: '/today.jpg' };
    const notifications = {
        BadgeTemplateType: { badgeNumber: 'badge' },
        BadgeNotification: function (xml) { this.xml = xml; },
        TileNotification: function (xml) { this.xml = xml; },
        BadgeUpdateManager: {
            getTemplateContent: () => ({ selectSingleNode: () => ({ setAttribute() {} }) }),
            createBadgeUpdaterForApplication: () => ({ update: () => events.push('badge') })
        },
        TileTemplateType: Object.fromEntries([1, 5, 9, 3, 4].map(n => ['tileWide310x150Text' + String(n).padStart(2, '0'), n])),
        TileUpdateManager: {
            getTemplateContent(type) {
                const nodes = Array.from({ length: type === 9 ? 2 : [3, 4].includes(type) ? 1 : 5 }, () => ({ appendChild(text) { this.text = text; } }));
                return { type, nodes, getElementsByTagName: () => nodes, createTextNode: text => text };
            },
            createTileUpdaterForApplication: () => ({ update(tile) {
                if (options.tileError) throw Error('tile failed');
                events.push({ tile: tile.xml });
            } })
        }
    };
    const context = {
        importScripts() {}, close() { events.push('close'); resolveClosed(); },
        WinJS: { Promise: { as: value => Promise.resolve(value), timeout: (ms, operation) => operation } },
        Windows: {
            UI: { WebUI: { WebUIBackgroundTaskInstance: { current: {
                task: { taskId: 'task-id' }, addEventListener(name, handler) { cancel = handler; }
            } } }, Notifications: notifications },
            Networking: { Connectivity: {
                NetworkConnectivityLevel: { internetAccess: 3 },
                NetworkInformation: { getInternetConnectionProfile: () => options.offline ? null : ({ getNetworkConnectivityLevel: () => 3 }) }
            } },
            Foundation: { Uri: function (url) { this.url = url; } },
            Web: { Http: { HttpClient: function () {
                this.close = () => events.push('http-close');
                this.getStringAsync = async uri => {
                    events.push('metadata');
                    assert.match(uri.url, /idx=0&n=1&mkt=en-US/);
                    if (options.metadataGate) await options.metadataGate;
                    if (options.httpError) throw Error('HTTP failed');
                    return options.raw === undefined ? JSON.stringify({ images: [image] }) : options.raw;
                };
                this.getBufferAsync = async () => { events.push('download'); return 'buffer'; };
            } } },
            Storage: {
                ApplicationData: { current: { localSettings: { values: settings }, temporaryFolder: {
                    createFileAsync: async () => { events.push('file'); return 'file'; }
                } } },
                CreationCollisionOption: { replaceExisting: 1 },
                FileIO: { writeBufferAsync: async () => { events.push('write'); } }
            },
            System: { UserProfile: { LockScreen: { setImageFileAsync: async () => {
                events.push('lock');
                if (options.lockGate) await options.lockGate;
                if (options.lockError) throw Error('lock failed');
                events.push('lock-done');
            } } } }
        }
    };
    vm.runInNewContext(source, context);
    if (options.inspect) await options.inspect({ events, settings, cancel });
    await closed;
    return { events, settings };
}
const enabled = { autoUpdateWallpaperIntheBackground: true };
for (const master of [false, true]) for (const lock of [false, true]) for (const tile of [false, true]) {
    test(`switches master=${master}, lock=${lock}, tile=${tile}`, async () => {
        const { events, settings } = await run({ autoUpdateWallpaperIntheBackground: master,
            isWallpaperSubmissionEnabled: lock, isDescriptionCopyEnabledWhileSwitchingWallpaper: tile });
        assert.equal(events.includes('metadata'), master);
        assert.equal(events.includes('download'), master && lock);
        assert.equal(events.includes('lock'), master && lock);
        assert.equal(events.some(e => e.tile), master && tile);
        assert.equal(settings.lastBackgroundUpdateStatus, master ? 'Succeeded' : 'Skipped');
        assert.ok(Number.isFinite(Date.parse(settings.lastRun)));
        assert.ok(Number.isFinite(Date.parse(settings.lastBackgroundUpdateCompletedAt)));
        assert.equal(settings['task-id'], settings.lastBackgroundUpdateStatus);
        assert.equal(events.at(-1), 'close');
    });
}
for (const style of ['1', '5', '9', '3', '4', undefined, 'invalid']) {
    test(`saved style ${style}`, async () => {
        const { events, settings } = await run({ ...enabled, selectedStyle: style, isDescriptionCopyEnabledWhileSwitchingWallpaper: true });
        const xml = events.find(e => e.tile).tile;
        assert.equal(xml.type, [1, 5, 9, 3, 4].includes(Number(style)) ? Number(style) : 9);
        assert.equal(xml.nodes[0].text, 'Title & <text>');
        if (xml.nodes.length > 1) assert.equal(xml.nodes[1].text, 'Description');
        if (xml.nodes.length > 2) assert.equal(xml.nodes[2].text, 'saved third line');
        assert.equal(settings.currentTileText0, 'Title & <text>');
    });
}
for (const options of [{ offline: true }, { httpError: true }, { raw: 'invalid JSON' }, { raw: '{"images":[]}' }]) {
    test(`metadata failure ${JSON.stringify(options)}`, async () => {
        const { events, settings } = await run({ ...enabled, isWallpaperSubmissionEnabled: true, isDescriptionCopyEnabledWhileSwitchingWallpaper: true }, options);
        assert.equal(settings.lastBackgroundUpdateStatus, 'Failed');
        assert.ok(settings.lastBackgroundUpdateError);
        assert.equal(events.includes('lock'), false);
        assert.equal(events.some(e => e.tile), false);
    });
}
test('lock failure still updates tile', async () => {
    const { events, settings } = await run({ ...enabled, isWallpaperSubmissionEnabled: true, isDescriptionCopyEnabledWhileSwitchingWallpaper: true }, { lockError: true });
    assert.ok(events.some(e => e.tile));
    assert.equal(settings.lastBackgroundUpdateStatus, 'Failed');
    assert.match(settings.lastBackgroundUpdateError, /LockScreen/);
});
test('tile failure still updates lock screen', async () => {
    const { events, settings } = await run({ ...enabled, isWallpaperSubmissionEnabled: true, isDescriptionCopyEnabledWhileSwitchingWallpaper: true }, { tileError: true });
    assert.ok(events.includes('lock-done'));
    assert.equal(settings.lastBackgroundUpdateStatus, 'Failed');
    assert.match(settings.lastBackgroundUpdateError, /Tile/);
});
test('worker waits for metadata and lock-screen completion', async () => {
    let releaseMetadata, releaseLock;
    const metadataGate = new Promise(resolve => { releaseMetadata = resolve; });
    const lockGate = new Promise(resolve => { releaseLock = resolve; });
    await run({ ...enabled, isWallpaperSubmissionEnabled: true }, { metadataGate, lockGate, inspect: async ({ events, settings }) => {
        await new Promise(resolve => setImmediate(resolve));
        assert.ok(events.includes('metadata'));
        assert.equal(settings.lastBackgroundUpdateStatus, 'Running');
        assert.ok(Number.isFinite(Date.parse(settings.lastRun)));
        assert.equal(settings.lastBackgroundUpdateCompletedAt, '');
        assert.equal(events.includes('close'), false);
        releaseMetadata();
        await new Promise(resolve => setImmediate(resolve));
        assert.ok(events.includes('lock'));
        assert.equal(events.includes('close'), false);
        releaseLock();
    } });
});

const foregroundSource = fs.readFileSync('Anemo_TileWizard/Anemo_TileWizard.Shared/js/default.js', 'utf8');
function displayRecord(values) {
    const output = [];
    const context = {
        Windows: { Storage: { ApplicationData: { current: { localSettings: { values } } } }, ApplicationModel: { Background: {}, Activation: {} } },
        WinJS: { Application: { start() {} } }
    };
    vm.createContext(context);
    vm.runInContext(foregroundSource, context);
    context.displayShape = text => output.push(text);
    context.displayLastBackgroundTaskRun();
    return output.join('\n');
}
test('foreground displays missing and legacy records', () => {
    assert.match(displayRecord({}), /尚无后台任务运行记录/);
    const message = displayRecord({ lastRun: 'old timestamp' });
    assert.match(message, /old timestamp/);
    assert.match(message, /旧版本未记录状态/);
});
for (const [status, label] of [['Succeeded', '成功'], ['Failed', '失败'], ['Canceled', '已被系统取消'], ['Skipped', '已跳过自动更新'], ['Running', '运行中']]) {
    test(`foreground displays ${status} with dates and errors`, () => {
        const message = displayRecord({ lastRun: 'start timestamp', lastBackgroundUpdateStatus: status,
            lastBackgroundUpdateCompletedAt: 'end timestamp', lastBackgroundUpdateError: 'network detail' });
        for (const text of ['start timestamp', 'end timestamp', label, 'network detail']) assert.ok(message.includes(text));
    });
}
