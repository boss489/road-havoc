import {CIRCUITS} from './circuits.ts';
import {validateProfile,type Profile} from './storage.ts';
export const BACKUP_LIMIT=256*1024;
export const BACKUP_FORMAT='road-havoc-profile';
export interface SaveBackup {format:typeof BACKUP_FORMAT;version:1;exportedAt:string;profile:Profile}
export function exportBackup(profile:Profile,now=new Date()):SaveBackup{return {format:BACKUP_FORMAT,version:1,exportedAt:now.toISOString(),profile:structuredClone(profile)};}
/** Reject unrelated, truncated or structurally incomplete files before any save is changed. */
export function parseBackup(text:string):SaveBackup {
  if(typeof text!=='string'||text.length>BACKUP_LIMIT)throw Error('백업 파일이 너무 큽니다.');
  let value:unknown;try{value=JSON.parse(text);}catch{throw Error('JSON 백업 파일이 아닙니다.');}
  if(!value||typeof value!=='object')throw Error('ROAD HAVOC 백업이 아닙니다.');
  const raw=value as Partial<SaveBackup>,p=raw.profile;
  if(raw.format!==BACKUP_FORMAT||raw.version!==1||typeof raw.exportedAt!=='string'||!Number.isFinite(Date.parse(raw.exportedAt))||!p||p.version!==1||!Number.isFinite(p.credits)||p.credits<0||!Number.isFinite(p.races)||p.races<0||!Array.isArray(p.owned)||!p.owned.includes('viper')||!p.settings||!p.harbor||!p.club||!Array.isArray(p.tour)||p.tour.length!==CIRCUITS.length||!p.tour.every(r=>r&&Array.isArray(r.events)&&r.events.length===3&&typeof r.boss==='boolean'&&Number.isFinite(r.best)))throw Error('지원하지 않거나 손상된 백업 파일입니다.');
  return {format:BACKUP_FORMAT,version:1,exportedAt:raw.exportedAt,profile:validateProfile(p)};
}
