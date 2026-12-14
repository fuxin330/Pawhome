import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { hashPassword } from './lib/security.js';

export const SCHEMA = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  nickname TEXT NOT NULL,
  phone TEXT DEFAULT '',
  role TEXT NOT NULL CHECK (role IN ('USER','INSTITUTION','ADMIN')),
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','DISABLED')),
  org_name TEXT DEFAULT '',
  org_city TEXT DEFAULT '',
  org_district TEXT DEFAULT '',
  org_street TEXT DEFAULT '',
  org_intro TEXT DEFAULT '',
  org_verified INTEGER NOT NULL DEFAULT 0,
  avatar_color TEXT DEFAULT '#2F6B57',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

CREATE TABLE IF NOT EXISTS pets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id INTEGER NOT NULL REFERENCES users(id),
  name TEXT NOT NULL,
  species TEXT NOT NULL CHECK (species IN ('CAT','DOG')),
  breed TEXT DEFAULT '',
  sex TEXT NOT NULL CHECK (sex IN ('MALE','FEMALE')),
  age_month INTEGER NOT NULL DEFAULT 12,
  size TEXT NOT NULL DEFAULT 'SMALL' CHECK (size IN ('SMALL','MEDIUM','LARGE')),
  city TEXT NOT NULL,
  district TEXT NOT NULL DEFAULT '',
  street TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL,
  requirements TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('DRAFT','PENDING','AVAILABLE','RESERVED','ADOPTED','OFF_SHELF','REJECTED')),
  cover_url TEXT DEFAULT '',
  view_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  published_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_pets_status ON pets(status);
CREATE INDEX IF NOT EXISTS idx_pets_species ON pets(species);
CREATE INDEX IF NOT EXISTS idx_pets_city ON pets(city);
CREATE INDEX IF NOT EXISTS idx_pets_district ON pets(district);
CREATE INDEX IF NOT EXISTS idx_pets_street ON pets(street);
CREATE INDEX IF NOT EXISTS idx_pets_owner ON pets(owner_id);

CREATE TABLE IF NOT EXISTS pet_images (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  pet_id INTEGER NOT NULL REFERENCES pets(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  sort_no INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_pet_images_pet ON pet_images(pet_id);

CREATE TABLE IF NOT EXISTS health_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  pet_id INTEGER NOT NULL REFERENCES pets(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('VACCINE','DEWORM','NEUTER','CHECKUP','OTHER')),
  record_date TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT DEFAULT '',
  next_due_date TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_health_pet ON health_records(pet_id, record_date);

CREATE TABLE IF NOT EXISTS favorites (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  pet_id INTEGER NOT NULL REFERENCES pets(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  PRIMARY KEY (user_id, pet_id)
);

CREATE TABLE IF NOT EXISTS applications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  pet_id INTEGER NOT NULL REFERENCES pets(id),
  applicant_id INTEGER NOT NULL REFERENCES users(id),
  reason TEXT NOT NULL,
  housing TEXT NOT NULL,
  experience TEXT NOT NULL,
  phone TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'SUBMITTED' CHECK (status IN ('SUBMITTED','REVIEWING','INTERVIEW','APPROVED','REJECTED','COMPLETED','CANCELLED')),
  review_note TEXT DEFAULT '',
  reviewed_by INTEGER,
  reviewed_at TEXT,
  completed_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_app_pet ON applications(pet_id);
CREATE INDEX IF NOT EXISTS idx_app_user ON applications(applicant_id);
CREATE INDEX IF NOT EXISTS idx_app_status ON applications(status);
CREATE UNIQUE INDEX IF NOT EXISTS uq_active_application
  ON applications(pet_id, applicant_id)
  WHERE status IN ('SUBMITTED','REVIEWING','INTERVIEW','APPROVED');

CREATE TABLE IF NOT EXISTS application_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  application_id INTEGER NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  from_status TEXT,
  to_status TEXT NOT NULL,
  operator_id INTEGER NOT NULL,
  note TEXT DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_app_logs ON application_logs(application_id, created_at);

CREATE TABLE IF NOT EXISTS follow_ups (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  application_id INTEGER NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  follow_date TEXT NOT NULL,
  method TEXT NOT NULL CHECK (method IN ('PHONE','WECHAT','VISIT','OTHER')),
  condition_note TEXT NOT NULL,
  next_date TEXT,
  created_by INTEGER NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_follow_app ON follow_ups(application_id, follow_date);

CREATE TABLE IF NOT EXISTS reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  reporter_id INTEGER NOT NULL REFERENCES users(id),
  target_type TEXT NOT NULL CHECK (target_type IN ('PET','USER','ARTICLE')),
  target_id INTEGER NOT NULL,
  reason_type TEXT NOT NULL,
  description TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','ACCEPTED','REJECTED')),
  handled_by INTEGER,
  handle_note TEXT DEFAULT '',
  handled_at TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_reports_status ON reports(status, created_at);

CREATE TABLE IF NOT EXISTS articles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  cover_url TEXT DEFAULT '',
  summary TEXT NOT NULL,
  content TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'GUIDE' CHECK (type IN ('GUIDE','STORY','NEWS')),
  status TEXT NOT NULL DEFAULT 'PUBLISHED' CHECK (status IN ('DRAFT','PUBLISHED','OFFLINE')),
  author_id INTEGER NOT NULL REFERENCES users(id),
  published_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  actor_id INTEGER,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id INTEGER,
  detail TEXT DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at);

CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  link TEXT DEFAULT '',
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_notify_user ON notifications(user_id, is_read, created_at);
`;

export const nowIso = () => new Date().toISOString();
const daysAgo = (n) => new Date(Date.now() - n * 86400000).toISOString();
const daysAhead = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);

export function createDb(path) {
  mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec(SCHEMA);
  return db;
}

function insertUser(db, u) {
  const stmt = db.prepare(`INSERT INTO users
    (username,password_hash,nickname,phone,role,status,org_name,org_city,org_district,org_street,org_intro,org_verified,avatar_color,created_at,updated_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
  return Number(stmt.run(u.username, hashPassword(u.password), u.nickname, u.phone || '', u.role, u.status || 'ACTIVE',
    u.org_name || '', u.org_city || '', u.org_district || '', u.org_street || '', u.org_intro || '', u.org_verified ? 1 : 0, u.avatar_color || '#2F6B57',
    u.created_at || nowIso(), u.created_at || nowIso()).lastInsertRowid);
}

function insertPet(db, p, ownerId, images, health) {
  const stmt = db.prepare(`INSERT INTO pets
    (owner_id,name,species,breed,sex,age_month,size,city,district,street,description,requirements,status,cover_url,view_count,created_at,updated_at,published_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
  const id = Number(stmt.run(ownerId, p.name, p.species, p.breed, p.sex, p.age_month, p.size, p.city, p.district, p.street,
    p.description, p.requirements, p.status, images[0], p.view_count || 0, p.created_at || daysAgo(20),
    p.created_at || daysAgo(20), p.published_at || (p.status === 'PENDING' || p.status === 'DRAFT' ? null : daysAgo(18))).lastInsertRowid);
  images.forEach((url, i) => db.prepare('INSERT INTO pet_images (pet_id,url,sort_no) VALUES (?,?,?)').run(id, url, i));
  for (const h of health) {
    db.prepare(`INSERT INTO health_records (pet_id,type,record_date,title,description,next_due_date,created_at)
      VALUES (?,?,?,?,?,?,?)`).run(id, h.type, h.date, h.title, h.desc || '', h.next || null, nowIso());
  }
  return id;
}

function logApplication(db, appId, from, to, operator, note, at) {
  db.prepare(`INSERT INTO application_logs (application_id,from_status,to_status,operator_id,note,created_at)
    VALUES (?,?,?,?,?,?)`).run(appId, from, to, operator, note, at);
}

export function seedDatabase(db) {
  const count = db.prepare('SELECT COUNT(*) AS c FROM users').get().c;
  if (count > 0) return false;

  db.exec('BEGIN');
  try {
    const t = nowIso();
    const u = {};
    u.admin = insertUser(db, { username: 'admin', password: 'Admin@123', nickname: '平台管理员', role: 'ADMIN', phone: '13000000001', avatar_color: '#21332D', created_at: daysAgo(120) });
    u.rescue = insertUser(db, { username: 'rescue', password: 'Rescue@123', nickname: '暖爪救助站', role: 'INSTITUTION', phone: '13800001001', org_name: '暖爪救助站', org_city: '合肥市', org_district: '蜀山区', org_street: '三里庵街道', org_intro: '成立于2019年的社区救助团队，专注于流浪猫犬的医疗、绝育与领养匹配。累计帮助260余只动物回家。', org_verified: 1, avatar_color: '#2F6B57', created_at: daysAgo(110) });
    u.rescue2 = insertUser(db, { username: 'rescue2', password: 'Rescue@123', nickname: '城南流浪动物之家', role: 'INSTITUTION', phone: '13800001002', org_name: '城南流浪动物之家', org_city: '合肥市', org_district: '包河区', org_street: '芜湖路街道', org_intro: '合肥本地志愿者团队，提供临时安置、基础医疗与领养回访服务。', org_verified: 1, avatar_color: '#B8763F', created_at: daysAgo(95) });
    u.foster = insertUser(db, { username: 'foster', password: 'Rescue@123', nickname: '小橘个人救助', role: 'INSTITUTION', phone: '13800001003', org_name: '小橘个人救助', org_city: '合肥市', org_district: '庐阳区', org_street: '三孝口街道', org_intro: '个人救助者，主要安置社区里的成年猫，坚持送养前家访与送养后回访。', org_verified: 1, avatar_color: '#C25B45', created_at: daysAgo(80) });
    u.adopter = insertUser(db, { username: 'adopter', password: 'Adopter@123', nickname: '林小满', role: 'USER', phone: '13800001234', avatar_color: '#D98B5F', created_at: daysAgo(60) });
    u.user2 = insertUser(db, { username: 'user2', password: 'User@123', nickname: '陈屿', role: 'USER', phone: '13900002345', avatar_color: '#6E8B74', created_at: daysAgo(55) });
    u.user3 = insertUser(db, { username: 'user3', password: 'User@123', nickname: '周晴', role: 'USER', phone: '13700003456', avatar_color: '#8B7A9E', created_at: daysAgo(40) });
    u.user4 = insertUser(db, { username: 'user4', password: 'User@123', nickname: '许知', role: 'USER', phone: '13600004567', avatar_color: '#B08A5A', created_at: daysAgo(32) });
    u.neworg = insertUser(db, { username: 'neworg', password: 'Rescue@123', nickname: '待认证救助小组', role: 'INSTITUTION', phone: '13800001004', org_name: '待认证救助小组', org_city: '合肥市', org_district: '瑶海区', org_street: '和平路街道', org_intro: '新加入的社区救助小组，认证资料审核中。', org_verified: 0, avatar_color: '#7B8D8A', created_at: daysAgo(10) });
    u.blocked = insertUser(db, { username: 'blocked', password: 'User@123', nickname: '已停用用户', role: 'USER', phone: '13500009999', status: 'DISABLED', avatar_color: '#999999', created_at: daysAgo(30) });

    const img = (name) => `/assets/pets/real/${name}`;
    const healthBase = (months) => [
      { type: 'VACCINE', date: daysAgo(90 + months), title: '完成核心疫苗', desc: '已完成猫三联/犬四联基础免疫，接种记录由合作医院存档。', next: daysAhead(180) },
      { type: 'DEWORM', date: daysAgo(45), title: '体内外驱虫', desc: '使用正规驱虫药，体重与剂量已登记。', next: daysAhead(90) },
      { type: 'CHECKUP', date: daysAgo(20), title: '入站健康检查', desc: '血常规、传染病筛查未见异常，精神状态良好。', next: null },
    ];
    const petDefs = [
      { name: '奶糖', species: 'CAT', breed: '中华田园猫', sex: 'FEMALE', age_month: 8, size: 'SMALL', city: '合肥市', district: '蜀山区', street: '三里庵街道', owner: 'rescue', status: 'AVAILABLE', photo: 'cat-01.jpg', views: 286,
        description: '奶糖是在蜀山区三里庵街道的小区车库被发现的，刚来时只有巴掌大。现在她已经学会用猫砂、会主动蹭人，也会在窗边安静地看鸟。她有一点慢热，但熟悉之后会变成一只黏人的小尾巴。',
        requirements: '希望领养人有稳定住所，阳台封窗，接受室内科学喂养；同意先视频沟通、再线下见面；能够接受至少 3 次回访。' },
      { name: '豆包', species: 'DOG', breed: '金毛混血', sex: 'MALE', age_month: 26, size: 'MEDIUM', city: '合肥市', district: '蜀山区', street: '稻香村街道', owner: 'rescue', status: 'AVAILABLE', photo: 'dog-01.jpg', views: 412,
        description: '豆包是个精力充沛的小伙子，喜欢草地和球。他已经学会坐下、等待和召回，出门会兴奋，但牵引绳走得很稳。对小朋友友好，看到快递员会尽职地“播报”。',
        requirements: '每天至少两次遛狗，接受它需要一定运动量；家庭全员同意养犬；租房需房东书面同意；不接受长期笼养。' },
      { name: '芝麻', species: 'CAT', breed: '狸花猫', sex: 'MALE', age_month: 18, size: 'SMALL', city: '合肥市', district: '庐阳区', street: '三孝口街道', owner: 'rescue', status: 'AVAILABLE', photo: 'cat-08.jpg', views: 198,
        description: '芝麻是典型的“外冷内热”。刚见面时会保持距离，但只要你坐下来，他就会慢慢靠近，最后把头放在你手心里。和其他猫相处融洽，适合有耐心、愿意给时间的人。',
        requirements: '接受室内喂养与封窗；家里最好有养猫经验；不强迫抱抱，尊重猫咪的边界；同意回访。' },
      { name: '可乐', species: 'DOG', breed: '边牧混血', sex: 'MALE', age_month: 38, size: 'MEDIUM', city: '合肥市', district: '包河区', street: '芜湖路街道', owner: 'rescue', status: 'AVAILABLE', photo: 'dog-02.jpg', views: 356,
        description: '可乐有一双会说话的眼睛。他被前主人遗弃在公园，但依然相信人。喜欢接飞盘、闻草和趴在脚边。体型不大但精力充沛，见到其他狗会先摇尾巴。',
        requirements: '有养犬经验或愿意学习；每天充足运动与嗅闻时间；租房需房东书面同意；不接受室外拴养。' },
      { name: '小满', species: 'CAT', breed: '橘猫', sex: 'FEMALE', age_month: 24, size: 'SMALL', city: '合肥市', district: '瑶海区', street: '和平路街道', owner: 'rescue2', status: 'AVAILABLE', photo: 'cat-09.jpg', views: 321,
        description: '小满是在小满节气那天来到站里的，因此得名。她亲人、话多，会在你下班时到门口迎接。喜欢被梳毛，对逗猫棒没有抵抗力。已绝育，适合单猫家庭。',
        requirements: '科学喂养，不喂人食；阳台封窗；接受定期回访；如遇不可抗力不能继续饲养，须联系救助站而非自行转送。' },
      { name: '阿福', species: 'DOG', breed: '巴哥犬', sex: 'MALE', age_month: 60, size: 'SMALL', city: '合肥市', district: '庐阳区', street: '逍遥津街道', owner: 'rescue2', status: 'RESERVED', photo: 'dog-04.jpg', views: 267,
        description: '阿福是只稳重的老男孩，散步不爆冲，喜欢晒太阳。他对人温顺，对陌生狗略谨慎。这个年纪的狗狗不需要太多运动，更需要一个安稳的家。',
        requirements: '优先考虑有养犬经验、作息稳定的家庭；接受老年犬可能的医疗支出；承诺不因生病遗弃。' },
      { name: '云朵', species: 'CAT', breed: '狮子猫混血', sex: 'FEMALE', age_month: 12, size: 'SMALL', city: '合肥市', district: '蜀山区', street: '笔架山街道', owner: 'foster', status: 'AVAILABLE', photo: 'cat-04.jpg', views: 502,
        description: '云朵有一身蓬松的浅色长毛和一双圆眼睛，是救助人从高架桥下带回来的。她胆子不大，但会和熟悉的猫一起玩。需要每天梳毛，适合安静、有耐心的家庭。',
        requirements: '封窗、室内喂养；每天梳毛；不接受笼养；领养前需完成一次线上家访。' },
      { name: '七喜', species: 'DOG', breed: '比格混血', sex: 'FEMALE', age_month: 24, size: 'MEDIUM', city: '合肥市', district: '包河区', street: '望湖街道', owner: 'foster', status: 'AVAILABLE', photo: 'dog-03.jpg', views: 478,
        description: '七喜鼻子很灵，已经学会坐下、等待和找玩具。她需要脑力和运动双重消耗，否则会自己发明“游戏”。适合愿意训练、喜欢户外的主人。',
        requirements: '有足够时间陪伴与训练；每天至少 1.5 小时户外活动；有养犬经验优先；不接受长期独处超过 8 小时。' },
      { name: '团子', species: 'CAT', breed: '黑白英短混血', sex: 'MALE', age_month: 6, size: 'SMALL', city: '合肥市', district: '肥西县', street: '上派镇', owner: 'rescue2', status: 'AVAILABLE', photo: 'cat-05.jpg', views: 190,
        description: '团子是个圆滚滚的小男孩，好奇心旺盛，喜欢钻进纸箱。和人玩时会收爪子，和其他小猫也能迅速打成一片。正在换牙，喜欢咬玩具。',
        requirements: '封窗；幼猫需要更多陪伴；按时完成后续疫苗；接受回访。' },
      { name: '旺仔', species: 'DOG', breed: '柯基', sex: 'MALE', age_month: 14, size: 'MEDIUM', city: '合肥市', district: '肥东县', street: '店埠镇', owner: 'rescue2', status: 'AVAILABLE', photo: 'dog-08.jpg', views: 344,
        description: '旺仔有一对飞机耳，表情丰富。他独立但亲人，喜欢被摸头，散步时喜欢闻每一个路口。对猫的兴趣过大，建议无猫家庭。',
        requirements: '牵引绳出行；有院子的家庭需做好围栏；无猫家庭优先；接受新手培训课程。' },
      { name: '桃子', species: 'CAT', breed: '灰白猫', sex: 'FEMALE', age_month: 36, size: 'SMALL', city: '合肥市', district: '蜀山区', street: '五里墩街道', owner: 'rescue', status: 'RESERVED', photo: 'cat-07.jpg', views: 233,
        description: '桃子是只温柔的灰白猫，喜欢在人的腿上睡觉。她已绝育，体检正常。因为原来的领养人临时出国，重新开放申请，目前已有申请在审核中。',
        requirements: '室内喂养、封窗；单猫或与性格温和的猫同住；接受回访。' },
      { name: '大壮', species: 'DOG', breed: '金毛混血', sex: 'MALE', age_month: 48, size: 'LARGE', city: '合肥市', district: '包河区', street: '骆岗街道', owner: 'rescue', status: 'ADOPTED', photo: 'dog-05.jpg', views: 611,
        description: '大壮已经找到了自己的家。它现在每天和主人一起晨跑，周末去郊外游泳。这个页面保留下来，作为一段温暖的记录。',
        requirements: '已完成领养。' },
      { name: '橘子', species: 'CAT', breed: '橘猫', sex: 'MALE', age_month: 24, size: 'SMALL', city: '合肥市', district: '瑶海区', street: '明光路街道', owner: 'rescue2', status: 'ADOPTED', photo: 'cat-03.jpg', views: 389,
        description: '橘子从一只瘦弱的流浪猫，变成了家里最会享受的成员。它喜欢纸箱、阳光和罐头，也喜欢在主人工作时趴在键盘上。',
        requirements: '已完成领养。' },
      { name: '小花', species: 'DOG', breed: '中华田园犬', sex: 'FEMALE', age_month: 30, size: 'MEDIUM', city: '合肥市', district: '长丰县', street: '双墩镇', owner: 'foster', status: 'PENDING', photo: 'dog-07.jpg', views: 22,
        description: '小花刚被救助不久，正在完成隔离观察和基础医疗。她有些怕生，但已经开始接受志愿者的抚摸。审核通过后会开放申请。',
        requirements: '待完善。' },
      { name: '黑豆', species: 'CAT', breed: '深色狸花', sex: 'MALE', age_month: 5, size: 'SMALL', city: '合肥市', district: '庐阳区', street: '双岗街道', owner: 'rescue2', status: 'PENDING', photo: 'cat-06.jpg', views: 18,
        description: '黑豆是同胞里最小的一只，刚学会吃幼猫粮。等完成疫苗和健康评估后会开放领养。',
        requirements: '待完善。' },
      { name: '米粒', species: 'DOG', breed: '泰迪混血', sex: 'FEMALE', age_month: 72, size: 'SMALL', city: '合肥市', district: '蜀山区', street: '南七街道', owner: 'rescue', status: 'OFF_SHELF', photo: 'dog-10.jpg', views: 88,
        description: '米粒因举报核查暂时下架，原发布信息正在补充医疗记录。',
        requirements: '待补充。' },
      { name: '汤圆', species: 'CAT', breed: '中华田园猫', sex: 'FEMALE', age_month: 15, size: 'SMALL', city: '合肥市', district: '巢湖市', street: '卧牛山街道', owner: 'rescue2', status: 'ADOPTED', photo: 'cat-02.jpg', views: 276,
        description: '汤圆已经回家了。新主人说，它现在最喜欢趴在窗台上看雨，晚上会准时上床睡觉。',
        requirements: '已完成领养。' },
      { name: '闪电', species: 'DOG', breed: '边牧混血', sex: 'MALE', age_month: 22, size: 'MEDIUM', city: '合肥市', district: '包河区', street: '包公街道', owner: 'foster', status: 'AVAILABLE', photo: 'dog-09.jpg', views: 159,
        description: '闪电跑起来像一阵风，但在家里安静得像一只大猫。他适合有跑步习惯的主人，也需要一个可以舒展身体的空间。',
        requirements: '每天有安全场地奔跑；牵引绳出行；有养犬经验优先；接受回访。' },
      { name: '布丁', species: 'CAT', breed: '狸花猫', sex: 'FEMALE', age_month: 48, size: 'SMALL', city: '合肥市', district: '蜀山区', street: '三里庵街道', owner: 'rescue', status: 'ADOPTED', photo: 'cat-10.jpg', views: 431,
        description: '布丁曾经在小区里独自生活，来到站里时很瘦。现在她已经被一位温柔的姐姐领养，正在学习如何做一只普通、快乐的家猫。',
        requirements: '已完成领养。' },
      { name: '年糕', species: 'DOG', breed: '杰克罗素梗混血', sex: 'FEMALE', age_month: 12, size: 'SMALL', city: '合肥市', district: '瑶海区', street: '长淮街道', owner: 'rescue2', status: 'AVAILABLE', photo: 'dog-06.jpg', views: 201,
        description: '年糕是只短腿小猎犬，精力充沛，喜欢跟着人从一个房间走到另一个房间。她正在学习独处，适合有陪伴时间的家庭。',
        requirements: '每天散步与嗅闻；定期驱虫；不接受长时间独处；接受回访。' },
    ];

    const petIds = {};
    petDefs.forEach((p, i) => {
      const images = [img(p.photo)];
      petIds[p.name] = insertPet(db, {
        ...p,
        created_at: daysAgo(40 - i),
      }, u[p.owner], images, healthBase(i % 3));
    });

    // Favorites
    const favs = [[u.adopter, '奶糖'], [u.adopter, '小满'], [u.adopter, '云朵'], [u.adopter, '团子'], [u.user2, '豆包'], [u.user2, '七喜'], [u.user3, '芝麻'], [u.user4, '年糕']];
    for (const [uid, name] of favs) {
      db.prepare('INSERT OR IGNORE INTO favorites (user_id,pet_id,created_at) VALUES (?,?,?)').run(uid, petIds[name], daysAgo(7));
    }

    // Applications and logs
    const mkApp = (pet, applicant, status, reason, housing, experience, phone, createdAt, reviewNote = '') => {
      const reviewed = ['APPROVED', 'REJECTED', 'COMPLETED'].includes(status);
      const stmt = db.prepare(`INSERT INTO applications
        (pet_id,applicant_id,reason,housing,experience,phone,status,review_note,reviewed_by,reviewed_at,completed_at,created_at,updated_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`);
      const id = Number(stmt.run(petIds[pet], applicant, reason, housing, experience, phone, status, reviewNote,
        reviewed ? u.rescue : null, reviewed ? daysAgo(5) : null, status === 'COMPLETED' ? daysAgo(3) : null,
        createdAt, daysAgo(2)).lastInsertRowid);
      logApplication(db, id, null, 'SUBMITTED', applicant, '提交领养申请', createdAt);
      if (['REVIEWING', 'INTERVIEW', 'APPROVED', 'REJECTED', 'COMPLETED'].includes(status)) logApplication(db, id, 'SUBMITTED', 'REVIEWING', u.rescue, '救助机构已查看申请，进入沟通', daysAgo(6));
      if (['INTERVIEW', 'APPROVED', 'COMPLETED'].includes(status)) logApplication(db, id, 'REVIEWING', 'INTERVIEW', u.rescue, '已电话沟通，约线下见面', daysAgo(5));
      if (['APPROVED', 'COMPLETED'].includes(status)) logApplication(db, id, 'INTERVIEW', 'APPROVED', u.rescue, reviewNote || '沟通顺利，同意领养，约定交接时间', daysAgo(4));
      if (status === 'REJECTED') logApplication(db, id, 'REVIEWING', 'REJECTED', u.rescue, reviewNote || '居住条件暂不匹配，建议完善封窗后再申请', daysAgo(2));
      if (status === 'COMPLETED') logApplication(db, id, 'APPROVED', 'COMPLETED', u.rescue, '已完成线下交接与物资移交', daysAgo(3));
      if (status === 'CANCELLED') logApplication(db, id, 'SUBMITTED', 'CANCELLED', applicant, '申请人主动取消', daysAgo(2));
      return id;
    };

    const app = {};
    app.a1 = mkApp('奶糖', u.adopter, 'SUBMITTED', '我一个人住，工作稳定，家里已经封窗。之前养过一只猫，希望能给奶糖一个安静、稳定的家。', '整租一居室，已封阳台，猫砂盆和猫爬架已准备好。', '有 3 年养猫经验，了解科学喂养和绝育。', '13800001234', daysAgo(3));
    app.a2 = mkApp('桃子', u.adopter, 'APPROVED', '很喜欢桃子温柔的性格，愿意每天陪她玩，也有能力承担定期体检费用。', '整租两居室，封窗，单独猫房。', '养猫 5 年，目前无其他宠物。', '13800001234', daysAgo(14), '家访通过，同意领养，等待交接。');
    app.a3 = mkApp('大壮', u.adopter, 'COMPLETED', '有大型犬饲养经验，每天晨跑，住处一楼带小院。', '一楼带院子，围栏已加高。', '养过金毛，了解大型犬关节护理。', '13800001234', daysAgo(35), '家访与试养均通过。');
    app.a4 = mkApp('豆包', u.user2, 'REVIEWING', '喜欢户外运动，周末常去徒步，希望有一只可以一起运动的伙伴。', '合租但房东同意养犬，附近有公园。', '第一次独立养狗，已参加训犬课程。', '13900002345', daysAgo(8));
    app.a5 = mkApp('橘子', u.user2, 'COMPLETED', '想给家里的老人找一个安静的陪伴，橘子性格温顺，很适合。', '自有两居室，封窗。', '有养猫经验。', '13900002345', daysAgo(40), '已完成交接。');
    app.a6 = mkApp('芝麻', u.user3, 'INTERVIEW', '被芝麻“外冷内热”的故事打动，愿意用时间慢慢建立信任。', '整租一居室，封窗，安静。', '养猫 2 年，了解猫咪应激。', '13700003456', daysAgo(10));
    app.a7 = mkApp('可乐', u.user3, 'REJECTED', '喜欢大狗，想带它一起跑步。', '合租，公共区域较小。', '无大型犬经验。', '13700003456', daysAgo(16), '居住空间与大型犬活动需求不匹配，建议考虑中型犬。');
    app.a8 = mkApp('小满', u.user4, 'SUBMITTED', '家里有稳定作息，想领养一只亲人的猫陪伴。', '自有住房，封窗。', '养猫 4 年。', '13600004567', daysAgo(2));
    app.a9 = mkApp('阿福', u.user4, 'APPROVED', '愿意给老年犬一个安稳的晚年，已了解老年犬医疗需求。', '一楼带小院，围栏完整。', '养过两只狗，其中一只是老年犬。', '13600004567', daysAgo(12), '家访通过，等待周末交接。');
    app.a10 = mkApp('云朵', u.user2, 'SUBMITTED', '喜欢长毛猫，愿意每天梳毛，家里安静。', '整租一居室，封窗。', '有养猫经验。', '13900002345', daysAgo(1));
    app.a11 = mkApp('七喜', u.user3, 'REJECTED', '想领养一只聪明的狗一起运动。', '工作较忙，白天家中无人。', '无养犬经验。', '13700003456', daysAgo(20), '每日独处时间过长，暂不适合七喜。');
    app.a12 = mkApp('团子', u.user4, 'SUBMITTED', '家里有一只性格温和的成年猫，想再领养一只小猫。', '自有住房，已封窗。', '养猫 3 年。', '13600004567', daysAgo(4));
    app.a13 = mkApp('旺仔', u.adopter, 'CANCELLED', '喜欢柴犬，想进一步了解。', '整租一居室。', '无养犬经验。', '13800001234', daysAgo(9));
    app.a14 = mkApp('汤圆', u.user3, 'COMPLETED', '第一眼就喜欢汤圆，愿意给它一个安静的家。', '自有住房，封窗。', '养猫 6 年。', '13700003456', daysAgo(30), '已完成交接。');
    app.a15 = mkApp('布丁', u.user4, 'COMPLETED', '心疼布丁的经历，想给它一个不再被繁殖利用的家。', '整租两居室，封窗。', '养猫 8 年。', '13600004567', daysAgo(25), '已完成交接。');

    // Follow-ups: 8 records
    const fups = [
      [app.a3, daysAgo(2), 'VISIT', '大壮适应良好，体重稳定，院子围栏牢固。主人已预约年度体检。', daysAhead(30)],
      [app.a3, daysAgo(20), 'WECHAT', '视频回访：精神好，能听懂坐下和等待，和邻居家的狗相处友好。', daysAgo(2)],
      [app.a5, daysAgo(5), 'PHONE', '橘子在新家吃饭正常，喜欢窗台，和老人相处融洽。', daysAhead(25)],
      [app.a5, daysAgo(18), 'VISIT', '上门回访：猫砂盆干净，家中已封窗，准备了猫抓板。', daysAgo(5)],
      [app.a14, daysAgo(4), 'WECHAT', '汤圆晚上会和主人一起睡，适应良好。', daysAhead(26)],
      [app.a14, daysAgo(18), 'PHONE', '饮食、排泄正常，已预约加强疫苗。', daysAgo(4)],
      [app.a15, daysAgo(3), 'VISIT', '布丁毛发状态改善，愿意主动亲近人，家中环境安静。', daysAhead(27)],
      [app.a15, daysAgo(16), 'PHONE', '第一周略有躲藏，目前已经会主动出来吃饭。', daysAgo(3)],
    ];
    for (const [aid, date, method, note, next] of fups) {
      db.prepare(`INSERT INTO follow_ups (application_id,follow_date,method,condition_note,next_date,created_by,created_at)
        VALUES (?,?,?,?,?,?,?)`).run(aid, date, method, note, next, u.rescue, date);
    }

    // Reports: 5
    const reports = [
      [u.user2, 'PET', petIds['米粒'], '信息不实', '页面写的疫苗记录和实际不一致，希望管理员核查。', 'ACCEPTED', u.admin, '已要求发布者补充医疗记录，暂时下架。', daysAgo(6)],
      [u.user3, 'PET', petIds['豆包'], '健康问题', '详情里没有说明是否有分离焦虑，建议补充。', 'PENDING', null, '', daysAgo(2)],
      [u.user4, 'PET', petIds['可乐'], '描述误导', '“温顺”描述与视频里表现不一致。', 'REJECTED', u.admin, '经核查视频为刚到站时拍摄，现状态已改善。', daysAgo(4)],
      [u.adopter, 'USER', u.neworg, '冒充机构', '该账号声称是救助站，但无法提供证明。', 'PENDING', null, '', daysAgo(1)],
      [u.user2, 'ARTICLE', 1, '内容错误', '文章里的疫苗时间建议与兽医说法不一致。', 'ACCEPTED', u.admin, '已联系作者修订并补充来源。', daysAgo(8)],
    ];
    for (const [reporter, type, target, reason, desc, status, handler, note, at] of reports) {
      db.prepare(`INSERT INTO reports (reporter_id,target_type,target_id,reason_type,description,status,handled_by,handle_note,handled_at,created_at)
        VALUES (?,?,?,?,?,?,?,?,?,?)`).run(reporter, type, target, reason, desc, status, handler, note, handler ? daysAgo(1) : null, at);
    }

    // Articles: 6
    const articleDefs = [
      {
        title: '领养前，请先回答这 8 个问题', slug: 'before-adoption-8-questions', type: 'GUIDE', cover: img('cat-01.jpg'),
        summary: '领养不是一时心软，而是一段十年左右的承诺。先把这些问题想清楚，再点“申请”。',
        content: `你准备养一只什么样的动物？\n\n是猫还是狗，成年还是幼年，长毛还是短毛？不同选择对应完全不同的时间、金钱和耐心。不要只看照片，先看自己的生活方式。\n\n你的住处允许养宠物吗？\n\n租房请确认房东与合租室友的书面同意；自有住房也要确认物业规定。阳台封窗、窗户限位、危险物品收纳，都是必须提前完成的改造。\n\n每天能拿出多少时间？\n\n狗需要遛，幼犬需要训练，猫需要陪玩和清理。请按“最忙的一天”而不是“最闲的一天”来估算。\n\n谁在你出差、生病或搬家时照顾它？\n\n提前找到至少一个可靠的备用照顾人，不要把“到时候再说”当作计划。\n\n你能承担哪些费用？\n\n疫苗、驱虫、绝育、年度体检、突发疾病，都是真实支出。建议预留一笔宠物医疗基金。\n\n家人是否全部同意？\n\n过敏、害怕、生活习惯差异，都会在共同生活后放大。请让所有同住者参与决定。\n\n你能接受它变老、生病、掉毛、叫闹吗？\n\n宠物不是永远可爱的幼崽。它会有坏习惯，也会变老。领养意味着接受完整生命周期。\n\n如果有一天真的不能继续饲养，你会怎么做？\n\n承诺不弃养、不随意转送，第一时间联系救助机构。把这条写进你的领养计划。`,
      },
      {
        title: '一只猫的 30 天适应期', slug: 'cat-first-30-days', type: 'GUIDE', cover: img('cat-04.jpg'),
        summary: '把新猫接回家后，不要急着抱它。给它一个安全的小房间，让适应按它自己的节奏发生。',
        content: `第 1—3 天：只做三件事\n\n准备一个安静、封闭的小房间，放好猫砂盆、水、食物和躲藏处。不要频繁打扰，不要强行抱抱。让它知道这里有安全的水和食物。\n\n第 4—7 天：建立固定节奏\n\n每天在固定时间喂食、清理猫砂，用轻声和它说话。可以坐在房间角落看书，让它主动靠近。若它躲藏，不要拖出来。\n\n第 2 周：探索与边界\n\n逐步打开房间门，让它自己决定是否探索。收好电线、药品、小物件，检查窗纱和阳台。多猫家庭需要先隔离，再通过气味交换慢慢介绍。\n\n第 3 周：陪玩与建立信任\n\n用逗猫棒进行短时多次的互动，结束后给一小份食物。不要用手逗猫。观察食欲、饮水、排泄和精神状态。\n\n第 4 周：稳定与复盘\n\n如果一切正常，可以安排一次体检，建立健康档案。记录它喜欢的玩具、躲藏点和作息。适应期不是比赛，有的猫需要一周，有的需要两个月。\n\n出现持续拒食、呕吐、腹泻、呼吸异常时，请及时就医，不要只依赖网络经验。`,
      },
      {
        title: '从害怕到打呼：小橘的回家日记', slug: 'orange-cat-home-diary', type: 'STORY', cover: img('cat-03.jpg'),
        summary: '领养人陈屿记录下橘子回家的第 1 天、第 7 天和第 30 天。改变不是一瞬间发生的。',
        content: `第 1 天，橘子缩在航空箱最里面，怎么也不肯出来。我们把箱子放在安静的角落，关灯，留了水和一点罐头，然后离开房间。\n\n第 3 天凌晨，监控里看到它悄悄出来吃了两口，又迅速躲回去。那一刻我们决定，不催它。\n\n第 7 天，它开始在我们吃饭时坐在两米外看。我们假装没看见，只把冻干放在它附近。晚上，它第一次在猫抓板上磨爪。\n\n第 14 天，它会在我们回家时从沙发底下探出头。虽然还不让摸，但会在同一个房间待着。\n\n第 30 天，它跳上了沙发，在陈屿腿边转了两圈，然后趴下，发出很轻的呼噜声。\n\n陈屿说：“不是我们治愈了它，是它决定再相信一次人。”\n\n领养一只受过伤的动物，需要的不只是爱心，还有不催促的耐心。`,
      },
      {
        title: '老年犬的领养，需要更多耐心', slug: 'senior-dog-adoption', type: 'STORY', cover: img('dog-07.jpg'),
        summary: '阿福 5 岁，不算太老，但已经不再是小狗。它需要的不是热闹，而是稳定。',
        content: `很多人领养时只看幼犬，觉得从小养更亲。但老年犬有它独特的温柔：作息稳定、性格成型、不需要漫长的手忙脚乱。\n\n阿福来到站里时，走路有点慢，牙齿也不好。志愿者给它做了全面体检，制定了软食计划。它不会跳上沙发，但会在你坐下时，慢慢把头靠在你膝盖上。\n\n它的领养人是一对退休夫妻。他们每天早晚各散步一次，路线固定，遇到其他狗会绕开。阿福很快就学会了在门口等他们换鞋。\n\n老年犬的领养家庭需要准备：\n\n- 更频繁的体检与合理的医疗预算；\n- 防滑地面、低边猫砂盆/狗窝；\n- 对失禁、行动变慢、睡眠增加的理解；\n- 不因生病而弃养的承诺。\n\n它们不需要你陪它跑很远，只需要你一直在。`,
      },
      {
        title: '2026 秋季绝育公益行动公告', slug: '2026-autumn-tnr', type: 'NEWS', cover: img('cat-08.jpg'),
        summary: '暖爪救助站联合三家合作医院，开放 60 个社区流浪猫绝育名额，10 月 15 日起接受申请。',
        content: `为控制社区流浪猫数量、降低疾病传播风险，暖爪救助站将于 2026 年 10 月 15 日至 11 月 30 日开展秋季 TNR（抓捕—绝育—放归）公益行动。\n\n一、名额与对象\n\n本次开放 60 个名额，优先面向合肥市蜀山区、包河区的社区流浪猫群护志愿者。每只猫需完成基础体检与疫苗评估。\n\n二、申请方式\n\n由社区群护志愿者统一登记，填写《流浪猫绝育申请表》，注明捕捉地点、数量、是否已接种疫苗。审核通过后，由救助站协调合作医院排期。\n\n三、费用说明\n\n基础绝育手术由公益基金承担；如需额外治疗、住院或疫苗，按医院实际收费由申请人承担。所有费用公开透明，可查询。\n\n四、注意事项\n\n请勿在未预约的情况下直接送医；术后需按医嘱护理，并在 7 天内完成放归评估。详细流程可联系救助站工作人员。\n\n本次行动的解释权归暖爪救助站所有。`,
      },
      {
        title: '如何判断一只流浪猫是否健康', slug: 'how-to-check-stray-cat', type: 'GUIDE', cover: img('cat-09.jpg'),
        summary: '不是所有流浪猫都需要立即抓捕。先远距离观察这 6 个指标，再决定下一步。',
        content: `一、精神状态\n\n健康的猫通常警觉，会对声音和移动作出反应。若长时间蜷缩、反应迟钝、走路不稳，需要优先关注。\n\n二、眼睛与鼻子\n\n眼睛应相对清亮，无明显大量分泌物；鼻子湿润但没有脓性鼻涕。眼鼻分泌物多、打喷嚏频繁，可能提示呼吸道问题。\n\n三、毛发与体况\n\n毛发打结、稀疏、局部脱毛，或肋骨明显突出，都可能说明营养不良或皮肤病。不要仅凭“瘦”判断，需结合进食情况。\n\n四、进食与饮水\n\n能正常进食、饮水是重要指标。若连续 24 小时拒食，尤其在寒冷天气，应尽快寻求专业帮助。\n\n五、排泄\n\n观察猫砂盆或固定排泄点。腹泻、便血、频繁蹲厕所但无尿，都是危险信号，后者可能是尿闭，需急诊。\n\n六、行动能力\n\n跛行、后腿无力、头部倾斜、抽搐，需要专业评估。不要自行喂药。\n\n如果你不确定，最稳妥的做法是联系当地救助机构或合作医院，描述观察到的症状，按指导行动。`,
      },
    ];
    for (const a of articleDefs) {
      db.prepare(`INSERT INTO articles (title,slug,cover_url,summary,content,type,status,author_id,published_at,created_at,updated_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?)`).run(a.title, a.slug, a.cover, a.summary, a.content, a.type, 'PUBLISHED', u.admin, daysAgo(10), daysAgo(10), daysAgo(10));
    }

    // Audit logs
    const audits = [
      [u.admin, 'PET_APPROVE', 'PET', petIds['奶糖'], '审核通过宠物「奶糖」', daysAgo(18)],
      [u.admin, 'PET_APPROVE', 'PET', petIds['豆包'], '审核通过宠物「豆包」', daysAgo(17)],
      [u.admin, 'REPORT_ACCEPT', 'REPORT', 1, '受理举报并下架「米粒」', daysAgo(6)],
      [u.rescue, 'APPLICATION_COMPLETE', 'APPLICATION', app.a3, '确认「大壮」领养交接完成', daysAgo(3)],
      [u.admin, 'USER_DISABLE', 'USER', u.blocked, '停用发布违规内容的账号', daysAgo(9)],
    ];
    for (const [actor, action, type, target, detail, at] of audits) {
      db.prepare('INSERT INTO audit_logs (actor_id,action,target_type,target_id,detail,created_at) VALUES (?,?,?,?,?,?)').run(actor, action, type, target, detail, at);
    }

    // Notifications
    const notifies = [
      [u.adopter, '申请已通过', '「桃子」的领养申请已通过，请与救助站约定交接时间。', '#/me/applications', 0, daysAgo(4)],
      [u.adopter, '领养完成', '「大壮」已完成交接，感谢你给它一个家。别忘了查看回访记录。', '#/me/applications', 1, daysAgo(3)],
      [u.rescue, '新的领养申请', '林小满提交了「奶糖」的领养申请，请及时查看。', '#/org/applications', 0, daysAgo(3)],
      [u.rescue, '待审核宠物', '「小花」的资料已提交，等待平台审核。', '#/org/pets', 1, daysAgo(2)],
      [u.admin, '新的举报', '收到一条关于「豆包」的举报，请处理。', '#/admin/reports', 0, daysAgo(2)],
      [u.user3, '申请状态更新', '「芝麻」的申请已进入见面沟通阶段。', '#/me/applications', 0, daysAgo(5)],
    ];
    for (const [uid, title, body, link, read, at] of notifies) {
      db.prepare('INSERT INTO notifications (user_id,title,body,link,is_read,created_at) VALUES (?,?,?,?,?,?)').run(uid, title, body, link, read, at);
    }

    db.exec('COMMIT');
    return true;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

export function resetDatabase(db) {
  db.exec('PRAGMA foreign_keys = OFF');
  for (const table of ['notifications', 'audit_logs', 'articles', 'reports', 'follow_ups', 'application_logs', 'applications', 'favorites', 'health_records', 'pet_images', 'pets', 'sessions', 'users']) {
    db.exec(`DELETE FROM ${table}`);
    db.exec(`DELETE FROM sqlite_sequence WHERE name='${table}'`);
  }
  db.exec('PRAGMA foreign_keys = ON');
  seedDatabase(db);
}