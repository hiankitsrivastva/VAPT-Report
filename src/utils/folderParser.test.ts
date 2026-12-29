import test from 'node:test';
import assert from 'node:assert/strict';
import { parseStructuredPoCFiles } from './folderParser';

test('parseStructuredPoCFiles parses Asset / Vulnerability / 1.png, 2.png, 10.png in numeric order', () => {
  const rawFiles = [
    {
      relativePath: 'BatchUpload/portal.apexfinserve.com/Broken_Object_Level_Authorization/10.png',
      filename: '10.png',
      mimeType: 'image/png',
      dataUrl: 'data:image/png;base64,ten',
    },
    {
      relativePath: 'BatchUpload/portal.apexfinserve.com/Broken_Object_Level_Authorization/2.png',
      filename: '2.png',
      mimeType: 'image/png',
      dataUrl: 'data:image/png;base64,two',
    },
    {
      relativePath: 'BatchUpload/portal.apexfinserve.com/Broken_Object_Level_Authorization/1.png',
      filename: '1.png',
      mimeType: 'image/png',
      dataUrl: 'data:image/png;base64,one',
    },
    {
      relativePath: 'BatchUpload/portal.apexfinserve.com/Broken_Object_Level_Authorization/steps.txt',
      filename: 'steps.txt',
      mimeType: 'text/plain',
      textContent: '1. Authenticate as User A\n2. Change account_id to User B',
    },
  ];

  const parsed = parseStructuredPoCFiles(rawFiles);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].assetName, 'portal.apexfinserve.com');
  assert.equal(parsed[0].cleanTitle, 'Broken Object Level Authorization');
  assert.equal(parsed[0].pocs.length, 3);
  assert.equal(parsed[0].pocs[0].filename, '1.png');
  assert.equal(parsed[0].pocs[1].filename, '2.png');
  assert.equal(parsed[0].pocs[2].filename, '10.png');
  assert.ok(parsed[0].stepsText.includes('Authenticate as User A'));
});
