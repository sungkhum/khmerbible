import {DatabaseSync,backup} from 'node:sqlite'
import {mkdirSync,readdirSync,renameSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {Kysely,sql} from 'kysely'
import {NodeSqliteDialect} from '@better-auth/kysely-adapter/node-sqlite-dialect'

export type FeedbackKind='ok'|'issue'|'suggestion'
export type FeedbackStatus='open'|'accepted'|'changed'|'declined'|'duplicate'|'withdrawn'
export interface Feedback{
  id:string,user_id:string,book:string,ref:string,
  // The wording this response judged. A later wording gets a new hash, so
  // old responses never carry over to text their author has not read.
  hash:string,km:string,snapshot:string,
  kind:FeedbackKind,category:string|null,comment:string|null,proposal:string|null,
  start:number|null,end:number|null,
  status:FeedbackStatus,decided_by:string|null,decided_at:number|null,reason:string|null,final:string|null,duplicate_of:string|null,
  created:number,updated:number
}
export interface Tables{
  saved:{user_id:string,book:string,ref:string,at:number,gone:number}
  note:{user_id:string,book:string,ref:string,body:string,hash:string,at:number}
  feedback:Feedback
  signoff:{user_id:string,book:string,ref:string,hash:string,role:string,at:number}
  review_event:{id?:number,feedback_id:string|null,book:string,ref:string,actor:string,action:string,detail:string|null,at:number}
  // Managed by the sign-in library. Only the columns read here are listed.
  user:{id:string,name:string,email:string,emailVerified:number,role:string|null,banned:number|null,createdAt:string}
}

// Sign-in and the application share this one connection. A second handle to
// the same file fails with "database is locked" while a sign-in is in progress.
export function open(path:string){
  const sqlite=new DatabaseSync(path,{timeout:5000})
  // FULL syncs every commit, so a power cut cannot take back a recorded
  // decision. At a few writes a second the cost is not noticeable.
  sqlite.exec('PRAGMA journal_mode=WAL;PRAGMA synchronous=FULL;PRAGMA foreign_keys=ON')
  const db=new Kysely<Tables>({dialect:new NodeSqliteDialect({database:sqlite})})
  return {db,sqlite}
}

// A copy taken while the server runs, checked before it is kept. Copies guard
// against a bad change or a mistaken delete. They sit on the same disk, so
// they do not replace one kept on another machine.
export async function copy(sqlite:DatabaseSync,folder:string){
  mkdirSync(folder,{recursive:true})
  const name='accounts-'+new Date().toISOString().slice(0,13).replace('T','-')+'.db',pending=join(folder,name+'.part')
  for(const end of ['','-wal','-shm'])rmSync(pending+end,{force:true})
  await backup(sqlite,pending)
  const made=new DatabaseSync(pending)
  const state=(made.prepare('PRAGMA quick_check').get() as {quick_check:string}).quick_check
  made.close()
  if(state!=='ok'){console.error('A database copy failed its check and was not kept',name);return}
  renameSync(pending,join(folder,name))
  // Keep a day of hourly copies, then the last copy of each day for two weeks.
  const days=new Set<string>()
  readdirSync(folder).filter(file=>/^accounts-\d{4}-\d\d-\d\d-\d\d\.db$/.test(file)).sort().reverse().forEach((file,index)=>{
    const day=file.slice(9,19)
    if(index<24||(!days.has(day)&&days.size<15))days.add(day)
    else rmSync(join(folder,file))
  })
}

// Only additive statements, so this can run on every start.
export async function migrate(db:Kysely<Tables>){
  for(const statement of [
    sql`CREATE TABLE IF NOT EXISTS saved(user_id TEXT NOT NULL,book TEXT NOT NULL,ref TEXT NOT NULL,at INTEGER NOT NULL,gone INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(user_id,book,ref)) WITHOUT ROWID`,
    sql`CREATE TABLE IF NOT EXISTS note(user_id TEXT NOT NULL,book TEXT NOT NULL,ref TEXT NOT NULL,body TEXT NOT NULL,hash TEXT NOT NULL,at INTEGER NOT NULL,PRIMARY KEY(user_id,book,ref)) WITHOUT ROWID`,
    sql`CREATE TABLE IF NOT EXISTS feedback(id TEXT PRIMARY KEY,user_id TEXT NOT NULL,book TEXT NOT NULL,ref TEXT NOT NULL,hash TEXT NOT NULL,km TEXT NOT NULL,snapshot TEXT NOT NULL,kind TEXT NOT NULL,category TEXT,comment TEXT,proposal TEXT,start INTEGER,end INTEGER,status TEXT NOT NULL DEFAULT 'open',decided_by TEXT,decided_at INTEGER,reason TEXT,final TEXT,duplicate_of TEXT,created INTEGER NOT NULL,updated INTEGER NOT NULL)`,
    // One "reads well" per person for each wording of a verse.
    sql`CREATE UNIQUE INDEX IF NOT EXISTS feedback_ok ON feedback(user_id,book,ref,hash) WHERE kind='ok' AND status!='withdrawn'`,
    // Finds a verse's responses, and holds everything the chapter map counts
    // so that count never has to open the rows themselves.
    sql`CREATE INDEX IF NOT EXISTS feedback_map ON feedback(book,ref,hash,status,kind,user_id)`,
    // The editors' lists, waiting by age and decided by decision. They leave
    // out "reads well", which is most rows and never waits for anyone.
    sql`CREATE INDEX IF NOT EXISTS feedback_desk ON feedback(status,book,created) WHERE kind!='ok'`,
    sql`CREATE INDEX IF NOT EXISTS feedback_desk_age ON feedback(status,created) WHERE kind!='ok'`,
    sql`CREATE INDEX IF NOT EXISTS feedback_desk_done ON feedback(status,decided_at) WHERE kind!='ok'`,
    sql`CREATE INDEX IF NOT EXISTS feedback_owner ON feedback(user_id,created)`,
    sql`CREATE TABLE IF NOT EXISTS signoff(user_id TEXT NOT NULL,book TEXT NOT NULL,ref TEXT NOT NULL,hash TEXT NOT NULL,role TEXT NOT NULL,at INTEGER NOT NULL,PRIMARY KEY(book,ref,hash,role,user_id)) WITHOUT ROWID`,
    // Append only. Decisions are corrected by a later event, never by an edit.
    sql`CREATE TABLE IF NOT EXISTS review_event(id INTEGER PRIMARY KEY AUTOINCREMENT,feedback_id TEXT,book TEXT NOT NULL,ref TEXT NOT NULL,actor TEXT NOT NULL,action TEXT NOT NULL,detail TEXT,at INTEGER NOT NULL)`,
    sql`CREATE INDEX IF NOT EXISTS review_event_item ON review_event(feedback_id,at)`,
  ])await statement.execute(db)
  // Keeps the query planner's statistics current as the tables grow.
  await sql`PRAGMA optimize=0x10002`.execute(db)
  setInterval(()=>{sql`PRAGMA optimize`.execute(db).catch(()=>{})},86400000).unref()
}
