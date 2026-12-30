import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  addPartToProject,
  base64ToBytes,
  bytesToBase64,
  createNewProject,
  deletePartFromProject,
  duplicateProject,
  formatRelativeTimeId,
  loadSavedUiMode,
  parseProjectBackupJson,
  renameProject,
  sanitizeFileSlug,
  saveUiMode,
  serializeProjectBackup,
  updatePartInProject,
} from './projectStorage';

describe('UI mode localStorage helpers', () => {
  it('saves and loads mobile/desktop choice and rejects unknown values', () => {
    const map = new Map<string, string>();
    const mockStorage = {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => {
        map.set(k, v);
      },
    };
    assert.equal(loadSavedUiMode(mockStorage), null);
    saveUiMode('mobile', mockStorage);
    assert.equal(loadSavedUiMode(mockStorage), 'mobile');
    saveUiMode('desktop', mockStorage);
    assert.equal(loadSavedUiMode(mockStorage), 'desktop');
    map.set('studio_cerita_ui_mode_v1', 'invalid');
    assert.equal(loadSavedUiMode(mockStorage), null);
  });
});

describe('project CRUD transforms', () => {
  it('creates, renames, duplicates, adds/updates/deletes parts cleanly', () => {
    const proj = createNewProject({
      title: 'Kumbang Sawah',
      idea: 'Petani dan kumbang ajaib',
      initialScript: 'Adegan 1: Pagi di sawah.',
      initialStoryJson: '{"shots":[{"durasi":3}]}',
      now: 1000,
    });
    assert.equal(proj.title, 'Kumbang Sawah');
    assert.equal(proj.parts.length, 1);
    assert.equal(proj.activePartId, proj.parts[0].id);

    const renamed = renameProject(proj, 'Kumbang Penjaga Sawah', 2000);
    assert.equal(renamed.title, 'Kumbang Penjaga Sawah');
    assert.equal(renamed.updatedAt, 2000);

    const withPart2 = addPartToProject(renamed, {
      script: 'Part 2: Hujan turun.',
      now: 3000,
    });
    assert.equal(withPart2.parts.length, 2);
    assert.equal(withPart2.parts[1].number, 2);
    assert.equal(withPart2.activePartId, withPart2.parts[1].id);
    assert.equal(withPart2.targetParts, 2);

    const updated = updatePartInProject(
      withPart2,
      withPart2.parts[1].id,
      { script: 'Part 2 revisi.' },
      4000,
    );
    assert.equal(updated.parts[1].script, 'Part 2 revisi.');
    assert.equal(updated.updatedAt, 4000);

    const dup = duplicateProject(updated, 5000);
    assert.notEqual(dup.id, updated.id);
    assert.equal(dup.title, 'Kumbang Penjaga Sawah (Salinan)');
    assert.equal(dup.parts.length, 2);
    assert.notEqual(dup.parts[0].id, updated.parts[0].id);

    const deleted = deletePartFromProject(updated, updated.parts[1].id, 6000);
    assert.equal(deleted.parts.length, 1);
    assert.equal(deleted.activePartId, deleted.parts[0].id);

    // Deleting the last remaining part is blocked
    const keepOne = deletePartFromProject(deleted, deleted.parts[0].id, 7000);
    assert.equal(keepOne.parts.length, 1);
  });
});

describe('project backup export & import', () => {
  it('round-trips project JSON and binary skill zip archive via base64', () => {
    const sampleBytes = new Uint8Array([80, 75, 3, 4, 10, 20, 30, 255]);
    const zipBase64 = bytesToBase64(sampleBytes);
    assert.deepEqual(Array.from(base64ToBytes(zipBase64)), Array.from(sampleBytes));

    const proj = createNewProject({
      title: 'Misteri Stasiun Tua!',
      idea: 'Kereta malam menghilang',
      initialScript: 'Malam hujan di peron.',
      initialStoryJson: '{"ukuran":[720,1280],"fps":24,"shots":[{"durasi":3}]}',
      skill: {
        id: 'sk_1',
        name: 'Stasiun Tua',
        fileName: 'stasiun_tua.zip',
        zipBase64,
        sizeBytes: sampleBytes.byteLength,
        updatedAt: 1000,
      },
      now: 1000,
    });

    const json = serializeProjectBackup(proj, 2000);
    const parsed = parseProjectBackupJson(json, { assignNewIds: true, now: 3000 });
    assert.equal(parsed.ok, true);
    if (!parsed.ok) return;

    assert.notEqual(parsed.project.id, proj.id);
    assert.equal(parsed.project.title, 'Misteri Stasiun Tua!');
    assert.equal(parsed.project.skill?.zipBase64, zipBase64);
    assert.equal(parsed.project.skill?.fileName, 'stasiun_tua.zip');
    assert.equal(sanitizeFileSlug(proj.title), 'misteri-stasiun-tua');
  });

  it('rejects malformed or incomplete backup files', () => {
    assert.equal(parseProjectBackupJson('bukan json').ok, false);
    assert.equal(parseProjectBackupJson('{"title":""}').ok, false);
    assert.equal(parseProjectBackupJson('{"title":"Tanpa Part","parts":[]}').ok, false);
  });

  it('formats relative Indonesian timestamps cleanly', () => {
    assert.equal(formatRelativeTimeId(10_000, 15_000), 'Baru saja');
    assert.equal(formatRelativeTimeId(0, 45_000), '45 dtk lalu');
    assert.equal(formatRelativeTimeId(0, 5 * 60_000), '5 mnt lalu');
    assert.equal(formatRelativeTimeId(0, 3 * 3600_000), '3 jam lalu');
  });
});
