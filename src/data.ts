import type { AppConfig, AppPack, Change } from './core/types.ts';
import reactApp from '../data/react/app.json' with { type: 'json' };
import reactChanges from '../data/react/changes.json' with { type: 'json' };
import routerApp from '../data/react-router/app.json' with { type: 'json' };
import routerChanges from '../data/react-router/changes.json' with { type: 'json' };
import vueApp from '../data/vue/app.json' with { type: 'json' };
import vueChanges from '../data/vue/changes.json' with { type: 'json' };
import nextApp from '../data/nextjs/app.json' with { type: 'json' };
import nextChanges from '../data/nextjs/changes.json' with { type: 'json' };
import tailwindApp from '../data/tailwind/app.json' with { type: 'json' };
import tailwindChanges from '../data/tailwind/changes.json' with { type: 'json' };
import bootstrapApp from '../data/bootstrap/app.json' with { type: 'json' };
import bootstrapChanges from '../data/bootstrap/changes.json' with { type: 'json' };
import typescriptApp from '../data/typescript/app.json' with { type: 'json' };
import typescriptChanges from '../data/typescript/changes.json' with { type: 'json' };
import javascriptApp from '../data/javascript/app.json' with { type: 'json' };
import javascriptChanges from '../data/javascript/changes.json' with { type: 'json' };
import htmlApp from '../data/html/app.json' with { type: 'json' };
import htmlChanges from '../data/html/changes.json' with { type: 'json' };
import cssApp from '../data/css/app.json' with { type: 'json' };
import cssChanges from '../data/css/changes.json' with { type: 'json' };
import mysqlApp from '../data/mysql/app.json' with { type: 'json' };
import mysqlChanges from '../data/mysql/changes.json' with { type: 'json' };
import postgresApp from '../data/postgresql/app.json' with { type: 'json' };
import postgresChanges from '../data/postgresql/changes.json' with { type: 'json' };
import sqlServerApp from '../data/sql-server/app.json' with { type: 'json' };
import sqlServerChanges from '../data/sql-server/changes.json' with { type: 'json' };
import pythonApp from '../data/python/app.json' with { type: 'json' };
import pythonChanges from '../data/python/changes.json' with { type: 'json' };
import pandasApp from '../data/pandas/app.json' with { type: 'json' };
import pandasChanges from '../data/pandas/changes.json' with { type: 'json' };
import djangoApp from '../data/django/app.json' with { type: 'json' };
import djangoChanges from '../data/django/changes.json' with { type: 'json' };
import nodeApp from '../data/node/app.json' with { type: 'json' };
import nodeChanges from '../data/node/changes.json' with { type: 'json' };
import vscodeApp from '../data/vscode/app.json' with { type: 'json' };
import vscodeChanges from '../data/vscode/changes.json' with { type: 'json' };
import excelApp from '../data/excel/app.json' with { type: 'json' };
import excelChanges from '../data/excel/changes.json' with { type: 'json' };
import wordApp from '../data/word/app.json' with { type: 'json' };
import wordChanges from '../data/word/changes.json' with { type: 'json' };
import powerpointApp from '../data/powerpoint/app.json' with { type: 'json' };
import powerpointChanges from '../data/powerpoint/changes.json' with { type: 'json' };
import outlookApp from '../data/outlook/app.json' with { type: 'json' };
import outlookChanges from '../data/outlook/changes.json' with { type: 'json' };
import teamsApp from '../data/teams/app.json' with { type: 'json' };
import teamsChanges from '../data/teams/changes.json' with { type: 'json' };
import sheetsApp from '../data/google-sheets/app.json' with { type: 'json' };
import sheetsChanges from '../data/google-sheets/changes.json' with { type: 'json' };
import docsApp from '../data/google-docs/app.json' with { type: 'json' };
import docsChanges from '../data/google-docs/changes.json' with { type: 'json' };
import notionApp from '../data/notion/app.json' with { type: 'json' };
import notionChanges from '../data/notion/changes.json' with { type: 'json' };
import blenderApp from '../data/blender/app.json' with { type: 'json' };
import blenderChanges from '../data/blender/changes.json' with { type: 'json' };
import unityApp from '../data/unity/app.json' with { type: 'json' };
import unityChanges from '../data/unity/changes.json' with { type: 'json' };
import unrealApp from '../data/unreal/app.json' with { type: 'json' };
import unrealChanges from '../data/unreal/changes.json' with { type: 'json' };
import godotApp from '../data/godot/app.json' with { type: 'json' };
import godotChanges from '../data/godot/changes.json' with { type: 'json' };

/** Every month from `since` to `checked`, in the shape of a release list. */
function months({ since, checked }: { since: string; checked: string }): [string, string][] {
  const list: [string, string][] = [];
  let [y, m] = since.split('-').map(Number) as [number, number];
  for (let id = since; id <= checked; id = `${y}-${String(m).padStart(2, '0')}`) {
    list.push([id, `${id}-01`]);
    if (++m > 12) { m = 1; y++; }
  }
  return list;
}

function pack(data: unknown, changes: unknown): AppPack {
  const app = data as AppConfig;
  // A language without versions has one "version", so that everything else can treat it like the others.
  if (app.living) return { app: { ...app, releases: [['now', app.checked]], latestStable: 'now' }, changes: (changes as Change[]).map((c) => ({ ...c, version: 'now' })) };
  return { app: app.continuous ? { ...app, releases: months(app.continuous), latestStable: app.continuous.checked } : app, changes: changes as Change[] };
}

/** To add an application: create data/<id>/app.json and changes.json, then add one line here. */
export const PACKS: AppPack[] = [
  pack(reactApp, reactChanges),
  pack(routerApp, routerChanges),
  pack(nextApp, nextChanges),
  pack(vueApp, vueChanges),
  pack(tailwindApp, tailwindChanges),
  pack(bootstrapApp, bootstrapChanges),
  pack(typescriptApp, typescriptChanges),
  pack(javascriptApp, javascriptChanges),
  pack(htmlApp, htmlChanges),
  pack(cssApp, cssChanges),
  pack(pythonApp, pythonChanges),
  pack(pandasApp, pandasChanges),
  pack(djangoApp, djangoChanges),
  pack(nodeApp, nodeChanges),
  pack(mysqlApp, mysqlChanges),
  pack(postgresApp, postgresChanges),
  pack(sqlServerApp, sqlServerChanges),
  pack(vscodeApp, vscodeChanges),
  pack(excelApp, excelChanges),
  pack(wordApp, wordChanges),
  pack(powerpointApp, powerpointChanges),
  pack(outlookApp, outlookChanges),
  pack(teamsApp, teamsChanges),
  pack(sheetsApp, sheetsChanges),
  pack(docsApp, docsChanges),
  pack(notionApp, notionChanges),
  pack(blenderApp, blenderChanges),
  pack(unityApp, unityChanges),
  pack(unrealApp, unrealChanges),
  pack(godotApp, godotChanges),
];

export const packById = (id: string): AppPack | undefined => PACKS.find((p) => p.app.id === id);
