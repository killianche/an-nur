// Run the real storage and queue against an in-memory Capacitor bridge.
import assert from 'node:assert/strict';

const mp3 = new Map();
const removed = [];
const prefs = new Map([['audio.downloads.v2', JSON.stringify({
  alafasy: Buffer.alloc(780).toString('base64'),
})]]);
const payload = Buffer.from('ID3sample-data');
const total = payload.length;
let fault = '';
let requests = 0;
const plugins = {
  Preferences: {
    get: ({key}) => ({ value: prefs.get(key) ?? null }),
    set: ({key,value}) => {
      if (fault === 'preferences') throw Error('unavailable');
      prefs.set(key,value);
    },
  },
  Filesystem: {
    getUri: () => ({ uri:'file:///audio' }),
    stat: ({path}) => {
      if (!mp3.has(path)) throw Error('missing');
      return { size: mp3.get(path).length };
    },
    writeFile: ({path,data}) => {
      if (fault === 'full') throw Error('ENOSPC');
      mp3.set(path, Buffer.from(data,'base64'));
    },
    appendFile: ({path,data}) => mp3.set(path,Buffer.concat([mp3.get(path),Buffer.from(data,'base64')])),
    deleteFile: ({path}) => mp3.delete(path),
    rmdir: ({path}) => {
      if (fault === 'remove') throw Error('permission denied');
      removed.push(path);
      for (const key of mp3.keys()) if (key.startsWith(path+'/')) mp3.delete(key);
    },
    readdir: () => ({files:[{name:'1'}]}),
  },
  CapacitorHttp: {
    request: ({headers}) => {
      const [,a,b] = /bytes=(\d+)-(\d+)/.exec(headers.Range).map(Number);
      if (b > 0) {
        requests++;
        if (fault === 'offline') throw Error('offline');
        if (fault === 'pause') dl.pauseDownload('alafasy');
      }
      return {
        status: fault === 'http' ? 200 : 206,
        headers:{ 'Content-Type':'audio/mpeg',
          'Content-Range':`bytes ${fault==='range' && b ? 1 : a}-${b}/${total}` },
        data:payload.subarray(a,b+(fault==='short' ? 0 : 1)).toString('base64'),
      };
    },
  },
};
globalThis.window = globalThis;
globalThis.webkit = {messageHandlers:{bridge:{}}};
globalThis.Capacitor = {
  PluginHeaders:Object.entries(plugins).map(([name,methods])=>({
    name, methods:Object.keys(methods).map(name=>({name,rtype:'promise'})),
  })),
  nativePromise:async(name,method,opts)=>plugins[name][method](opts),
};
const store = await import('../src/lib/audioStore.ts');
const dl = await import('../src/lib/audioDownloads.ts');
await store.initAudioStore();
assert.ok(store.isOfflineSupported());
const id = 'alafasy';
const legacy = (r,s) => {
  store.markDownloaded(r,s,1);
  mp3.set(store.ayahFilePath(r,s,1),Buffer.from('old'));
};
const whole = s=>store.surahFilePath(id,s);
const replace = {kind:'all',replace:true};
const status = () => dl.getDownloadState(id).status;
legacy(id,1);
legacy(id,78);
legacy('ajmi',1);
mp3.set(whole(78),payload);
store.markSurahFile(id,78);
assert.deepEqual(dl.wholeTargets(id,replace),[1,78]);
assert.equal(dl.wholeTargets(id,{kind:'all'}).length,113);
for (fault of ['offline','http','range','short','full','pause','preferences','remove']) {
  await dl.startDownload(id,replace);
  assert.equal(status(),fault==='pause'?'paused':'error',fault);
  assert.equal(store.downloadedCount(id),2);
  assert.equal(removed.length,0);
  assert.ok(mp3.has(store.ayahFilePath(id,1,1)));
}
fault = '';
requests = 0;
await dl.startDownload(id,replace);
assert.equal(status(),'idle');
assert.equal(requests,0,'reuse verified duplicates');
assert.equal(store.downloadedCount(id),0);
assert.equal(store.surahFileCount(id),2);
assert.equal(store.downloadedCount('ajmi'),1);
assert.deepEqual(removed,['audio/alafasy/1','audio/alafasy/78']);
assert.deepEqual(mp3.get(whole(1)),payload);
assert.deepEqual(mp3.get(whole(78)),payload);
assert.ok(store.localSurahSrc(1,id));
assert.equal(store.localAyahSrc(1,1,id),null);
legacy(id,2);
legacy(id,3);
mp3.set(whole(2),payload.subarray(0,4));
await dl.startDownload(id,{kind:'surah',surah:2,replace:true});
assert.deepEqual(mp3.get(whole(2)),payload);
assert.deepEqual(dl.wholeTargets(id,replace),[3]);
fault='pause';
await dl.replaceLibraries([id,'ajmi']);
assert.equal(status(),'paused');
assert.equal(dl.getDownloadState('ajmi').status,'idle');
assert.equal(store.downloadedCount('ajmi'),1);
fault='';
await dl.replaceLibraries([id,'ajmi']);
assert.equal(store.downloadedCount(id)+store.downloadedCount('ajmi'),0);
assert.equal(store.surahFileCount(id),4);
assert.equal(store.surahFileCount('ajmi'),1);
await dl.removeDownload(id,2);
assert.ok(!mp3.has(whole(2)));
await dl.removeDownload(id);
assert.equal(store.surahFileCount(id),0);
assert.deepEqual(JSON.parse(prefs.get('audio.surahFiles.v1')),{ajmi:[1]});
legacy(id,1);
fault='http';
await dl.startDownload(id,{kind:'surah',surah:1,replace:true});
assert.equal(status(),'error');
assert.equal(store.downloadedCount(id),1);
console.log('PASS offline upgrades, failures, resume, batch and deletion');

// Reproduce a full library plus one duplicate, and a partial second reciter.
fault = '';
const { ayahsInSurah } = await import('../src/lib/ayahNumbering.ts');
for (let s=1; s<=114; s++) {
  for (let a=1; a<=ayahsInSurah(s); a++) store.markDownloaded(id,s,a);
  if (s<=79) legacy('shaatree',s);
}
mp3.set(whole(1),payload);
store.markSurahFile(id,1);
assert.equal(store.downloadedCount(id),6236);
requests=0;
await dl.replaceLibraries([id,'shaatree']);
assert.equal(requests,113+79);
assert.equal(store.surahFileCount(id),114);
assert.equal(store.surahFileCount('shaatree'),79);
assert.equal(store.downloadedCount('shaatree')+store.downloadedCount(id),0);
assert.equal(store.hasSurahFile('shaatree',80),false);
assert.equal(store.hasSurahFile('ajmi',1),true);
assert.equal(dl.missingCount('shaatree',{kind:'all'}),35);
assert.equal(dl.missingCount('shaatree',replace),0);
console.log('PASS full 6236 ayahs and partial 79-surah library');

const { adjacentSurah } = await import('../src/lib/reciters.ts');
const mid = 'merzhoev';
const all = {kind:'all'};
assert.equal(dl.missingCount(mid,all),80);
assert.equal(adjacentSurah(mid,9,1),12);
assert.equal(adjacentSurah(mid,12,-1),9);
requests = 0;
await dl.startDownload(mid,all);
assert.equal(requests,80);
assert.equal(store.surahFileCount(mid),80);
assert.equal(dl.missingCount(mid,all),0);
assert.equal(store.hasSurahFile(mid,10),false);
assert.ok(store.localSurahSrc(12,mid));
await dl.startDownload(mid,all);
assert.equal(requests,80);
await dl.removeDownload(mid);
assert.equal(store.surahFileCount(mid),0);
console.log('PASS Merzhoev 80 recordings, gaps, offline URL, retry and deletion');

const {reciterById,alternateSurahUrl,surahAudioUrl} = await import('../src/lib/reciters.ts');
const primary = surahAudioUrl(mid,18);
const mirror = 'https://audio.example.org/merzhoev/018.mp3';
reciterById(mid).surahAudioMirror = 'https://audio.example.org/merzhoev/';
assert.equal(alternateSurahUrl(mid,18,primary),mirror);
assert.equal(alternateSurahUrl(mid,18,mirror),primary);
assert.equal(alternateSurahUrl(mid,10,primary),null);
assert.equal(alternateSurahUrl('yasser',18,primary),null);
const getRange = plugins.CapacitorHttp.request;
const routes = [];
plugins.CapacitorHttp.request = opts => {
  routes.push(opts.url);
  if (opts.url === primary && opts.headers.Range !== 'bytes=0-0') throw Error('network lost');
  return getRange(opts);
};
await dl.downloadSurahFile(mid,18);
assert.deepEqual(routes,[primary,primary,mirror]);
assert.deepEqual(mp3.get(store.surahFilePath(mid,18)),payload);
await dl.removeDownload(mid);
plugins.CapacitorHttp.request = opts => {
  if (opts.url === primary) throw Error('offline');
  return getRange(opts);
};
assert.equal(await dl.downloadSurahFile(mid,18),true);
assert.equal(store.hasSurahFile(mid,18),true);
await dl.removeDownload(mid);
reciterById(mid).surahAudioMirror = 'http://audio.example.org';
assert.equal(alternateSurahUrl(mid,18,primary),null);
console.log('PASS Merzhoev alternate origin on failed probe and interrupted download');
