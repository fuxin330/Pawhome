import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomId, maskPhone, hashPassword, verifyPassword } from './lib/security.js';
import {
  HttpError, ok, requireString, optionalString, requireEnum, numberParam, parsePage,
} from './lib/http.js';

const ROLES = ['USER', 'INSTITUTION', 'ADMIN'];
const PET_STATUS = ['DRAFT', 'PENDING', 'AVAILABLE', 'RESERVED', 'ADOPTED', 'OFF_SHELF', 'REJECTED'];
const APP_STATUS = ['SUBMITTED', 'REVIEWING', 'INTERVIEW', 'APPROVED', 'REJECTED', 'COMPLETED', 'CANCELLED'];
const ACTIVE_APP = ['SUBMITTED', 'REVIEWING', 'INTERVIEW', 'APPROVED'];

const routes = [];
function route(method, path, handler, options = {}) {
  routes.push({ method, path, handler, ...options });
}
function matchRoute(method, pathname) {
  for (const item of routes) {
    if (item.method !== method) continue;
    const a = item.path.split('/');
    const b = pathname.split('/');
    if (a.length !== b.length) continue;
    const params = {};
    let matched = true;
    for (let i = 0; i < a.length; i++) {
      if (a[i].startsWith(':')) params[a[i].slice(1)] = decodeURIComponent(b[i]);
      else if (a[i] !== b[i]) { matched = false; break; }
    }
    if (matched) return { ...item, params };
  }
  return null;
}

function auth(ctx, roles = null) {
  if (!ctx.user) throw new HttpError(401, '请先登录', 'UNAUTHORIZED');
  if (roles && !roles.includes(ctx.user.role)) throw new HttpError(403, '没有权限执行此操作', 'FORBIDDEN');
  return ctx.user;
}

function audit(db, actorId, action, targetType, targetId, detail) {
  db.prepare('INSERT INTO audit_logs (actor_id,action,target_type,target_id,detail,created_at) VALUES (?,?,?,?,?,?)')
    .run(actorId || null, action, targetType, targetId ?? null, detail || '', new Date().toISOString());
}

function notify(db, userId, title, body, link = '') {
  db.prepare('INSERT INTO notifications (user_id,title,body,link,is_read,created_at) VALUES (?,?,?,?,0,?)')
    .run(userId, title, body, link, new Date().toISOString());
}

function userView(row, { self = false } = {}) {
  if (!row) return null;
  return {
    id: row.id,
    username: row.username,
    nickname: row.nickname,
    phone: self ? row.phone : maskPhone(row.phone),
    role: row.role,
    status: row.status,
    orgName: row.org_name,
    orgCity: row.org_city,
    orgDistrict: row.org_district || '',
    orgStreet: row.org_street || '',
    orgIntro: row.org_intro,
    orgVerified: Boolean(row.org_verified),
    avatarColor: row.avatar_color,
    createdAt: row.created_at,
  };
}

function petView(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    species: row.species,
    breed: row.breed,
    sex: row.sex,
    ageMonth: row.age_month,
    size: row.size,
    city: row.city,
    district: row.district || '',
    street: row.street || '',
    description: row.description,
    requirements: row.requirements,
    status: row.status,
    coverUrl: row.cover_url,
    viewCount: row.view_count,
    createdAt: row.created_at,
    publishedAt: row.published_at,
    favoriteCount: Number(row.favorite_count || 0),
    applicationCount: Number(row.application_count || 0),
    owner: {
      id: row.owner_id,
      nickname: row.owner_name,
      orgName: row.org_name,
      orgCity: row.org_city,
      orgDistrict: row.org_district || '',
      orgStreet: row.org_street || '',
      orgVerified: Boolean(row.org_verified),
      avatarColor: row.owner_color,
      phone: row.owner_phone ? maskPhone(row.owner_phone) : '',
    },
  };
}

function getPetRow(db, id) {
  return db.prepare(`SELECT p.*, u.nickname AS owner_name, u.org_name, u.org_city, u.org_district, u.org_street, u.org_verified,
      u.avatar_color AS owner_color, u.phone AS owner_phone,
      (SELECT COUNT(*) FROM favorites f WHERE f.pet_id=p.id) AS favorite_count,
      (SELECT COUNT(*) FROM applications a WHERE a.pet_id=p.id AND a.status IN ('SUBMITTED','REVIEWING','INTERVIEW','APPROVED')) AS application_count
    FROM pets p JOIN users u ON u.id=p.owner_id WHERE p.id=?`).get(Number(id));
}

function petDetail(db, id, viewer) {
  const row = getPetRow(db, id);
  if (!row) throw new HttpError(404, '宠物不存在', 'NOT_FOUND');
  const visible = ['AVAILABLE', 'RESERVED', 'ADOPTED'].includes(row.status);
  if (!visible && !(viewer && (viewer.role === 'ADMIN' || viewer.id === row.owner_id))) {
    throw new HttpError(404, '宠物不存在或尚未公开', 'NOT_FOUND');
  }
  const images = db.prepare('SELECT id,url,sort_no FROM pet_images WHERE pet_id=? ORDER BY sort_no,id').all(row.id);
  const health = db.prepare('SELECT * FROM health_records WHERE pet_id=? ORDER BY record_date DESC,id DESC').all(row.id);
  const isFavorite = viewer ? Boolean(db.prepare('SELECT 1 FROM favorites WHERE user_id=? AND pet_id=?').get(viewer.id, row.id)) : false;
  const activeApplication = viewer ? db.prepare(`SELECT id,status FROM applications WHERE pet_id=? AND applicant_id=? AND status IN ('SUBMITTED','REVIEWING','INTERVIEW','APPROVED')`).get(row.id, viewer.id) : null;
  const owner = Boolean(viewer && (viewer.id === row.owner_id || viewer.role === 'ADMIN'));
  return {
    ...petView(row),
    images: images.map((i) => i.url),
    healthRecords: health.map((h) => ({
      id: h.id, type: h.type, recordDate: h.record_date, title: h.title, description: h.description, nextDueDate: h.next_due_date,
    })),
    isFavorite,
    isOwner: Boolean(viewer && viewer.id === row.owner_id),
    activeApplicationId: activeApplication ? activeApplication.id : null,
    activeApplicationStatus: activeApplication ? activeApplication.status : null,
    owner: { ...petView(row).owner, phone: owner && row.owner_phone ? row.owner_phone : maskPhone(row.owner_phone) },
  };
}

function appView(db, row) {
  if (!row) return null;
  const pet = db.prepare('SELECT id,name,species,cover_url,status,city,district,street,owner_id FROM pets WHERE id=?').get(row.pet_id);
  const applicant = db.prepare('SELECT id,username,nickname,phone,org_name,avatar_color FROM users WHERE id=?').get(row.applicant_id);
  const owner = db.prepare('SELECT id,username,nickname,phone,org_name,org_city,org_district,org_street,org_verified,avatar_color FROM users WHERE id=?').get(pet?.owner_id);
  return {
    id: row.id,
    petId: row.pet_id,
    applicantId: row.applicant_id,
    reason: row.reason,
    housing: row.housing,
    experience: row.experience,
    phone: row.phone,
    status: row.status,
    reviewNote: row.review_note,
    reviewedAt: row.reviewed_at,
    completedAt: row.completed_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    pet: pet ? { id: pet.id, name: pet.name, species: pet.species, coverUrl: pet.cover_url, status: pet.status, city: pet.city, district: pet.district, street: pet.street } : null,
    applicant: applicant ? {
      id: applicant.id, username: applicant.username, nickname: applicant.nickname,
      phone: maskPhone(applicant.phone), orgName: applicant.org_name, avatarColor: applicant.avatar_color,
    } : null,
    org: owner ? {
      id: owner.id, nickname: owner.nickname, orgName: owner.org_name, orgCity: owner.org_city,
      orgDistrict: owner.org_district, orgStreet: owner.org_street, orgVerified: Boolean(owner.org_verified),
      phone: maskPhone(owner.phone), avatarColor: owner.avatar_color,
    } : null,
    logs: db.prepare('SELECT l.*, u.nickname AS operator_name FROM application_logs l LEFT JOIN users u ON u.id=l.operator_id WHERE l.application_id=? ORDER BY l.created_at, l.id').all(row.id)
      .map((l) => ({ id: l.id, fromStatus: l.from_status, toStatus: l.to_status, note: l.note, operatorName: l.operator_name, createdAt: l.created_at })),
    followUps: db.prepare('SELECT f.*, u.nickname AS creator_name FROM follow_ups f LEFT JOIN users u ON u.id=f.created_by WHERE f.application_id=? ORDER BY f.follow_date DESC,f.id DESC').all(row.id)
      .map((f) => ({ id: f.id, followDate: f.follow_date, method: f.method, conditionNote: f.condition_note, nextDate: f.next_date, creatorName: f.creator_name, createdAt: f.created_at })),
  };
}

function appRow(db, id) {
  return db.prepare('SELECT * FROM applications WHERE id=?').get(Number(id));
}

function canSeeApplication(db, row, user) {
  if (!user) return false;
  if (user.role === 'ADMIN') return true;
  if (row.applicant_id === user.id) return true;
  const pet = db.prepare('SELECT owner_id FROM pets WHERE id=?').get(row.pet_id);
  return pet && pet.owner_id === user.id;
}

function articleView(row) {
  return {
    id: row.id, title: row.title, slug: row.slug, coverUrl: row.cover_url, summary: row.summary,
    content: row.content, type: row.type, status: row.status, publishedAt: row.published_at,
    createdAt: row.created_at, authorName: row.author_name || '平台编辑部', readMinutes: Math.max(2, Math.ceil((row.content || '').length / 350)),
  };
}

function dateOnly(value, field) {
  const s = requireString(value, field, { max: 10 });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) throw new HttpError(400, `${field}格式应为 YYYY-MM-DD`, 'VALIDATION_ERROR', { field });
  return s;
}

// ---------------------------------------------------------------------------
// Auth
// ---------------------------------------------------------------------------
route('POST', '/api/auth/register', async ({ db, body }) => {
  const username = requireString(body.username, '用户名', { min: 3, max: 24 });
  if (!/^[A-Za-z0-9_]+$/.test(username)) throw new HttpError(400, '用户名只能包含字母、数字和下划线', 'VALIDATION_ERROR', { field: 'username' });
  const password = requireString(body.password, '密码', { min: 8, max: 64 });
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) throw new HttpError(400, '密码需同时包含字母和数字', 'VALIDATION_ERROR', { field: 'password' });
  const nickname = requireString(body.nickname, '昵称', { max: 30 });
  const role = body.role === 'INSTITUTION' ? 'INSTITUTION' : 'USER';
  const phone = optionalString(body.phone, '手机号', { max: 20 });
  if (phone && !/^1[3-9]\d{9}$/.test(phone)) throw new HttpError(400, '请输入有效的手机号', 'VALIDATION_ERROR', { field: 'phone' });
  const orgName = role === 'INSTITUTION' ? requireString(body.orgName, '机构名称', { max: 60 }) : '';
  const orgCity = role === 'INSTITUTION' ? requireString(body.orgCity || '合肥市', '所在城市', { max: 20 }) : '';
  const orgDistrict = role === 'INSTITUTION' ? requireString(body.orgDistrict, '所在行政区', { max: 20 }) : '';
  const orgStreet = role === 'INSTITUTION' ? requireString(body.orgStreet, '所在街道/镇', { max: 30 }) : '';
  const orgIntro = role === 'INSTITUTION' ? optionalString(body.orgIntro, '机构简介', { max: 500 }) : '';
  if (db.prepare('SELECT 1 FROM users WHERE username=?').get(username)) throw new HttpError(409, '用户名已被使用', 'USERNAME_TAKEN');
  const now = new Date().toISOString();
  const colors = ['#2F6B57', '#C25B45', '#B8763F', '#6E8B74', '#8B7A9E', '#B08A5A'];
  const info = db.prepare(`INSERT INTO users (username,password_hash,nickname,phone,role,status,org_name,org_city,org_district,org_street,org_intro,org_verified,avatar_color,created_at,updated_at)
    VALUES (?,?,?,?,?, 'ACTIVE', ?,?,?,?,?,0,?,?,?)`).run(username, hashPassword(password), nickname, phone, role, orgName, orgCity, orgDistrict, orgStreet, orgIntro,
    colors[Math.floor(Math.random() * colors.length)], now, now);
  const user = db.prepare('SELECT * FROM users WHERE id=?').get(Number(info.lastInsertRowid));
  audit(db, user.id, 'USER_REGISTER', 'USER', user.id, `注册账号 ${username}`);
  if (role === 'INSTITUTION') {
    const admins = db.prepare("SELECT id FROM users WHERE role='ADMIN' AND status='ACTIVE'").all();
    for (const a of admins) notify(db, a.id, '新的机构入驻申请', `${orgName} 提交了机构认证资料，请审核。`, '#/admin/users');
  }
  return { user: userView(user, { self: true }) };
});

route('POST', '/api/auth/login', async ({ db, body, req }) => {
  const username = requireString(body.username, '用户名', { max: 64 });
  const password = requireString(body.password, '密码', { max: 128 });
  const key = `${req.socket.remoteAddress}|${username}`;
  const bucket = loginBuckets.get(key) || { count: 0, first: Date.now() };
  if (Date.now() - bucket.first > 10 * 60 * 1000) { bucket.count = 0; bucket.first = Date.now(); }
  if (bucket.count >= 5) throw new HttpError(429, '登录失败次数过多，请 10 分钟后再试', 'TOO_MANY_ATTEMPTS');
  const row = db.prepare('SELECT * FROM users WHERE username=?').get(username);
  if (!row || !verifyPassword(password, row.password_hash)) {
    bucket.count += 1;
    loginBuckets.set(key, bucket);
    throw new HttpError(401, '用户名或密码错误', 'BAD_CREDENTIALS');
  }
  if (row.status !== 'ACTIVE') throw new HttpError(403, '账号已被停用，请联系管理员', 'ACCOUNT_DISABLED');
  loginBuckets.delete(key);
  const token = randomId() + randomId();
  const expires = new Date(Date.now() + 7 * 86400000).toISOString();
  db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(new Date().toISOString());
  db.prepare('INSERT INTO sessions (token,user_id,expires_at,created_at) VALUES (?,?,?,?)').run(token, row.id, expires, new Date().toISOString());
  audit(db, row.id, 'USER_LOGIN', 'USER', row.id, '登录成功');
  return { user: userView(row, { self: true }), token, expiresAt: expires };
});

route('POST', '/api/auth/logout', async ({ db, req, res, body, cookies }) => {
  const token = cookies.paw_session;
  if (token) db.prepare('DELETE FROM sessions WHERE token=?').run(token);
  res.setHeader('Set-Cookie', 'paw_session=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax');
  return { loggedOut: true };
}, { auth: true });

route('GET', '/api/auth/me', async ({ db, user }) => {
  if (!user) return { user: null };
  const unread = db.prepare('SELECT COUNT(*) AS c FROM notifications WHERE user_id=? AND is_read=0').get(user.id).c;
  return { user: userView(user, { self: true }), unreadNotifications: Number(unread) };
});

route('PATCH', '/api/auth/me', async ({ db, user, body }) => {
  const u = auth({ user });
  const nickname = body.nickname === undefined ? u.nickname : requireString(body.nickname, '昵称', { max: 30 });
  const phone = body.phone === undefined ? u.phone : optionalString(body.phone, '手机号', { max: 20 });
  if (phone && !/^1[3-9]\d{9}$/.test(phone)) throw new HttpError(400, '请输入有效的手机号', 'VALIDATION_ERROR', { field: 'phone' });
  const orgName = u.role === 'INSTITUTION' && body.orgName !== undefined ? requireString(body.orgName, '机构名称', { max: 60 }) : u.org_name;
  const orgCity = u.role === 'INSTITUTION' && body.orgCity !== undefined ? requireString(body.orgCity, '所在城市', { max: 20 }) : u.org_city;
  const orgDistrict = u.role === 'INSTITUTION' && body.orgDistrict !== undefined ? requireString(body.orgDistrict, '所在行政区', { max: 20 }) : u.org_district;
  const orgStreet = u.role === 'INSTITUTION' && body.orgStreet !== undefined ? requireString(body.orgStreet, '所在街道/镇', { max: 30 }) : u.org_street;
  const orgIntro = u.role === 'INSTITUTION' && body.orgIntro !== undefined ? optionalString(body.orgIntro, '机构简介', { max: 500 }) : u.org_intro;
  db.prepare('UPDATE users SET nickname=?,phone=?,org_name=?,org_city=?,org_district=?,org_street=?,org_intro=?,updated_at=? WHERE id=?')
    .run(nickname, phone, orgName, orgCity, orgDistrict, orgStreet, orgIntro, new Date().toISOString(), u.id);
  return { user: userView(db.prepare('SELECT * FROM users WHERE id=?').get(u.id), { self: true }) };
}, { auth: true });

// ---------------------------------------------------------------------------
// Uploads
// ---------------------------------------------------------------------------
route('POST', '/api/uploads', async ({ db, user, body, rootDir }) => {
  const u = auth({ user }, ['USER', 'INSTITUTION', 'ADMIN']);
  const dataUrl = requireString(body.dataUrl, '图片数据', { max: 7 * 1024 * 1024 });
  const m = /^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=\s]+)$/.exec(dataUrl);
  if (!m) throw new HttpError(400, '仅支持 JPG、PNG、WebP 图片', 'INVALID_IMAGE');
  const ext = m[1] === 'jpeg' || m[1] === 'jpg' ? 'jpg' : m[1];
  const buffer = Buffer.from(m[2].replace(/\s/g, ''), 'base64');
  if (buffer.length > 5 * 1024 * 1024) throw new HttpError(413, '单张图片不能超过 5MB', 'IMAGE_TOO_LARGE');
  const dir = join(rootDir, 'data', 'uploads');
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  const filename = `${Date.now()}-${randomId()}.${ext}`;
  writeFileSync(join(dir, filename), buffer);
  audit(db, u.id, 'UPLOAD_IMAGE', 'FILE', null, `上传图片 ${filename}`);
  return { url: `/uploads/${filename}` };
}, { auth: true });

// ---------------------------------------------------------------------------
// Pets
// ---------------------------------------------------------------------------
route('GET', '/api/pets', async ({ db, query, user }) => {
  const { page, size, offset } = parsePage(query);
  const where = [];
  const params = [];
  const mine = query.get('mine') === '1';
  if (mine) {
    const u = auth({ user });
    where.push('p.owner_id=?'); params.push(u.id);
  } else {
    where.push("p.status IN ('AVAILABLE','RESERVED','ADOPTED')");
  }
  const q = (query.get('q') || '').trim();
  if (q) { where.push('(p.name LIKE ? OR p.breed LIKE ? OR p.description LIKE ? OR p.district LIKE ? OR p.street LIKE ?)'); const like = `%${q}%`; params.push(like, like, like, like, like); }
  const species = query.get('species');
  if (species === 'CAT' || species === 'DOG') { where.push('p.species=?'); params.push(species); }
  const city = query.get('city');
  if (city) { where.push('p.city=?'); params.push(city); }
  const district = query.get('district');
  if (district) { where.push('p.district=?'); params.push(district); }
  const street = query.get('street');
  if (street) { where.push('p.street=?'); params.push(street); }
  const sex = query.get('sex');
  if (sex === 'MALE' || sex === 'FEMALE') { where.push('p.sex=?'); params.push(sex); }
  const petSize = query.get('size');
  if (['SMALL', 'MEDIUM', 'LARGE'].includes(petSize)) { where.push('p.size=?'); params.push(petSize); }
  const age = query.get('age');
  if (age === 'BABY') where.push('p.age_month < 12');
  if (age === 'YOUNG') where.push('p.age_month >= 12 AND p.age_month < 36');
  if (age === 'ADULT') where.push('p.age_month >= 36 AND p.age_month < 96');
  if (age === 'SENIOR') where.push('p.age_month >= 96');
  if (['AVAILABLE', 'RESERVED', 'ADOPTED'].includes(query.get('status')) && !mine) { where.push('p.status=?'); params.push(query.get('status')); }
  const order = query.get('sort') === 'popular' ? 'p.view_count DESC, p.id DESC'
    : query.get('sort') === 'age' ? 'p.age_month ASC, p.id DESC' : 'p.id DESC';
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const total = Number(db.prepare(`SELECT COUNT(*) AS c FROM pets p ${whereSql}`).get(...params).c);
  const rows = db.prepare(`SELECT p.*, u.nickname AS owner_name, u.org_name, u.org_city, u.org_district, u.org_street, u.org_verified,
      u.avatar_color AS owner_color,
      (SELECT COUNT(*) FROM favorites f WHERE f.pet_id=p.id) AS favorite_count,
      (SELECT COUNT(*) FROM applications a WHERE a.pet_id=p.id AND a.status IN ('SUBMITTED','REVIEWING','INTERVIEW','APPROVED')) AS application_count
    FROM pets p JOIN users u ON u.id=p.owner_id ${whereSql}
    ORDER BY ${order} LIMIT ? OFFSET ?`).all(...params, size, offset);
  return { list: rows.map(petView), page, size, total, totalPages: Math.ceil(total / size) };
});

route('GET', '/api/pets/:id', async ({ db, params, user }) => {
  const data = petDetail(db, params.id, user);
  if (['AVAILABLE', 'RESERVED', 'ADOPTED'].includes(data.status) && !data.isOwner) {
    db.prepare('UPDATE pets SET view_count=view_count+1 WHERE id=?').run(data.id);
    data.viewCount += 1;
  }
  return data;
});

route('POST', '/api/pets', async ({ db, user, body }) => {
  const u = auth({ user }, ['USER', 'INSTITUTION', 'ADMIN']);
  const data = validatePet(body);
  const status = body.status === 'DRAFT' ? 'DRAFT' : 'PENDING';
  const now = new Date().toISOString();
  db.exec('BEGIN');
  try {
    const info = db.prepare(`INSERT INTO pets (owner_id,name,species,breed,sex,age_month,size,city,district,street,description,requirements,status,cover_url,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(u.id, data.name, data.species, data.breed, data.sex, data.ageMonth, data.size,
      data.city, data.district, data.street, data.description, data.requirements, status, data.images[0] || '', now, now);
    const id = Number(info.lastInsertRowid);
    data.images.forEach((url, i) => db.prepare('INSERT INTO pet_images (pet_id,url,sort_no) VALUES (?,?,?)').run(id, url, i));
    saveHealth(db, id, data.healthRecords);
    db.exec('COMMIT');
    audit(db, u.id, status === 'DRAFT' ? 'PET_DRAFT' : 'PET_SUBMIT', 'PET', id, `创建宠物「${data.name}」`);
    if (status === 'PENDING') {
      for (const a of db.prepare("SELECT id FROM users WHERE role='ADMIN'").all()) notify(db, a.id, '待审核宠物', `${u.nickname} 提交了「${data.name}」的发布审核。`, '#/admin/pets');
    }
    return petDetail(db, id, u);
  } catch (e) { db.exec('ROLLBACK'); throw e; }
}, { auth: true });

route('PUT', '/api/pets/:id', async ({ db, user, params, body }) => {
  const u = auth({ user }, ['USER', 'INSTITUTION', 'ADMIN']);
  const row = db.prepare('SELECT * FROM pets WHERE id=?').get(Number(params.id));
  if (!row) throw new HttpError(404, '宠物不存在', 'NOT_FOUND');
  if (row.owner_id !== u.id && u.role !== 'ADMIN') throw new HttpError(403, '只能编辑自己发布的宠物', 'FORBIDDEN');
  const data = validatePet(body, { partial: true, current: row });
  db.exec('BEGIN');
  try {
    db.prepare(`UPDATE pets SET name=?,species=?,breed=?,sex=?,age_month=?,size=?,city=?,district=?,street=?,description=?,requirements=?,cover_url=?,updated_at=? WHERE id=?`)
      .run(data.name, data.species, data.breed, data.sex, data.ageMonth, data.size, data.city, data.district, data.street, data.description, data.requirements,
        data.images[0] || row.cover_url, new Date().toISOString(), row.id);
    if (Array.isArray(body.images)) {
      db.prepare('DELETE FROM pet_images WHERE pet_id=?').run(row.id);
      data.images.forEach((url, i) => db.prepare('INSERT INTO pet_images (pet_id,url,sort_no) VALUES (?,?,?)').run(row.id, url, i));
    }
    if (Array.isArray(body.healthRecords)) {
      db.prepare('DELETE FROM health_records WHERE pet_id=?').run(row.id);
      saveHealth(db, row.id, data.healthRecords);
    }
    db.exec('COMMIT');
    audit(db, u.id, 'PET_EDIT', 'PET', row.id, `编辑宠物「${data.name}」`);
    return petDetail(db, row.id, u);
  } catch (e) { db.exec('ROLLBACK'); throw e; }
}, { auth: true });

route('POST', '/api/pets/:id/submit', async ({ db, user, params }) => {
  const u = auth({ user }, ['USER', 'INSTITUTION', 'ADMIN']);
  const row = db.prepare('SELECT * FROM pets WHERE id=?').get(Number(params.id));
  if (!row) throw new HttpError(404, '宠物不存在', 'NOT_FOUND');
  if (row.owner_id !== u.id && u.role !== 'ADMIN') throw new HttpError(403, '只能提交自己的宠物', 'FORBIDDEN');
  if (['DRAFT', 'REJECTED', 'OFF_SHELF'].includes(row.status)) {
    db.prepare("UPDATE pets SET status='PENDING',updated_at=? WHERE id=?").run(new Date().toISOString(), row.id);
    audit(db, u.id, 'PET_SUBMIT', 'PET', row.id, '重新提交审核');
  }
  return petDetail(db, row.id, u);
}, { auth: true });

route('DELETE', '/api/pets/:id', async ({ db, user, params }) => {
  const u = auth({ user }, ['USER', 'INSTITUTION', 'ADMIN']);
  const row = db.prepare('SELECT * FROM pets WHERE id=?').get(Number(params.id));
  if (!row) throw new HttpError(404, '宠物不存在', 'NOT_FOUND');
  if (row.owner_id !== u.id && u.role !== 'ADMIN') throw new HttpError(403, '只能下架自己的宠物', 'FORBIDDEN');
  db.prepare("UPDATE pets SET status='OFF_SHELF',updated_at=? WHERE id=?").run(new Date().toISOString(), row.id);
  audit(db, u.id, 'PET_OFF_SHELF', 'PET', row.id, '下架宠物');
  return { id: row.id, status: 'OFF_SHELF' };
}, { auth: true });

route('POST', '/api/pets/:id/favorite', async ({ db, user, params }) => {
  const u = auth({ user });
  const pet = db.prepare('SELECT id FROM pets WHERE id=?').get(Number(params.id));
  if (!pet) throw new HttpError(404, '宠物不存在', 'NOT_FOUND');
  db.prepare('INSERT OR IGNORE INTO favorites (user_id,pet_id,created_at) VALUES (?,?,?)').run(u.id, pet.id, new Date().toISOString());
  return { favorite: true };
}, { auth: true });

route('DELETE', '/api/pets/:id/favorite', async ({ db, user, params }) => {
  const u = auth({ user });
  db.prepare('DELETE FROM favorites WHERE user_id=? AND pet_id=?').run(u.id, Number(params.id));
  return { favorite: false };
}, { auth: true });

route('GET', '/api/me/favorites', async ({ db, user }) => {
  const u = auth({ user });
  const rows = db.prepare(`SELECT p.*, u.nickname AS owner_name, u.org_name, u.org_city, u.org_district, u.org_street, u.org_verified,
      u.avatar_color AS owner_color,
      (SELECT COUNT(*) FROM favorites f WHERE f.pet_id=p.id) AS favorite_count,
      (SELECT COUNT(*) FROM applications a WHERE a.pet_id=p.id AND a.status IN ('SUBMITTED','REVIEWING','INTERVIEW','APPROVED')) AS application_count
    FROM favorites f JOIN pets p ON p.id=f.pet_id JOIN users u ON u.id=p.owner_id WHERE f.user_id=? ORDER BY f.created_at DESC`).all(u.id);
  return rows.map(petView);
}, { auth: true });

// ---------------------------------------------------------------------------
// Applications
// ---------------------------------------------------------------------------
route('POST', '/api/pets/:id/applications', async ({ db, user, params, body }) => {
  const u = auth({ user }, ['USER', 'INSTITUTION']);
  const pet = db.prepare('SELECT * FROM pets WHERE id=?').get(Number(params.id));
  if (!pet) throw new HttpError(404, '宠物不存在', 'NOT_FOUND');
  if (pet.owner_id === u.id) throw new HttpError(400, '不能申请领养自己发布的宠物', 'OWN_PET');
  if (pet.status !== 'AVAILABLE') throw new HttpError(409, '该宠物当前不可申请领养', 'PET_UNAVAILABLE');
  const reason = requireString(body.reason, '申请理由', { min: 10, max: 1000 });
  const housing = requireString(body.housing, '居住情况', { min: 5, max: 500 });
  const experience = requireString(body.experience, '养宠经验', { min: 2, max: 500 });
  const phone = requireString(body.phone, '联系电话', { max: 20 });
  if (!/^1[3-9]\d{9}$/.test(phone)) throw new HttpError(400, '请输入有效的手机号', 'VALIDATION_ERROR', { field: 'phone' });
  if (body.agree !== true) throw new HttpError(400, '请确认领养承诺', 'AGREEMENT_REQUIRED');
  if (db.prepare(`SELECT 1 FROM applications WHERE pet_id=? AND applicant_id=? AND status IN ('SUBMITTED','REVIEWING','INTERVIEW','APPROVED')`).get(pet.id, u.id)) {
    throw new HttpError(409, '你已提交过该宠物的领养申请，请勿重复提交', 'DUPLICATE_APPLICATION');
  }
  const now = new Date().toISOString();
  const info = db.prepare(`INSERT INTO applications (pet_id,applicant_id,reason,housing,experience,phone,status,created_at,updated_at)
    VALUES (?,?,?,?,?,?, 'SUBMITTED', ?,?)`).run(pet.id, u.id, reason, housing, experience, phone, now, now);
  const id = Number(info.lastInsertRowid);
  db.prepare('INSERT INTO application_logs (application_id,from_status,to_status,operator_id,note,created_at) VALUES (?,?,?,?,?,?)')
    .run(id, null, 'SUBMITTED', u.id, '提交领养申请', now);
  notify(db, pet.owner_id, '新的领养申请', `${u.nickname} 提交了「${pet.name}」的领养申请。`, '#/org/applications');
  audit(db, u.id, 'APPLICATION_CREATE', 'APPLICATION', id, `申请领养「${pet.name}」`);
  return appView(db, appRow(db, id));
}, { auth: true });

route('GET', '/api/me/applications', async ({ db, user }) => {
  const u = auth({ user });
  const rows = db.prepare('SELECT * FROM applications WHERE applicant_id=? ORDER BY id DESC').all(u.id);
  return rows.map((r) => appView(db, r));
}, { auth: true });

route('GET', '/api/applications/:id', async ({ db, user, params }) => {
  const row = appRow(db, params.id);
  if (!row) throw new HttpError(404, '申请不存在', 'NOT_FOUND');
  if (!canSeeApplication(db, row, user)) throw new HttpError(403, '无权查看该申请', 'FORBIDDEN');
  return appView(db, row);
}, { auth: true });

route('GET', '/api/org/applications', async ({ db, user, query }) => {
  const u = auth({ user }, ['INSTITUTION', 'ADMIN']);
  const where = u.role === 'ADMIN' ? [] : ['p.owner_id=?'];
  const params = u.role === 'ADMIN' ? [] : [u.id];
  if (APP_STATUS.includes(query.get('status'))) { where.push('a.status=?'); params.push(query.get('status')); }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const rows = db.prepare(`SELECT a.* FROM applications a JOIN pets p ON p.id=a.pet_id ${whereSql} ORDER BY a.id DESC`).all(...params);
  return rows.map((r) => appView(db, r));
}, { auth: true });

route('POST', '/api/applications/:id/transition', async ({ db, user, params, body }) => {
  const u = auth({ user }, ['USER', 'INSTITUTION', 'ADMIN']);
  const row = appRow(db, params.id);
  if (!row) throw new HttpError(404, '申请不存在', 'NOT_FOUND');
  const pet = db.prepare('SELECT * FROM pets WHERE id=?').get(row.pet_id);
  const isOwner = pet && pet.owner_id === u.id;
  const isApplicant = row.applicant_id === u.id;
  const action = requireString(body.action, '操作', { max: 20 });
  const note = optionalString(body.note, '备注', { max: 500 });
  const now = new Date().toISOString();
  const allowed = {
    review: ['SUBMITTED'], interview: ['REVIEWING'], approve: ['SUBMITTED', 'REVIEWING', 'INTERVIEW'],
    reject: ['SUBMITTED', 'REVIEWING', 'INTERVIEW'], complete: ['APPROVED'], cancel: ['SUBMITTED', 'REVIEWING', 'INTERVIEW', 'APPROVED'],
  };
  if (!allowed[action]) throw new HttpError(400, '不支持的操作', 'INVALID_ACTION');
  if (!allowed[action].includes(row.status)) throw new HttpError(409, `当前状态（${row.status}）不能执行该操作`, 'INVALID_TRANSITION');
  if (action === 'cancel') {
    if (!isApplicant && !isOwner && u.role !== 'ADMIN') throw new HttpError(403, '无权取消该申请', 'FORBIDDEN');
  } else if (!isOwner && u.role !== 'ADMIN') {
    throw new HttpError(403, '只有宠物发布者可以处理该申请', 'FORBIDDEN');
  }
  if (action === 'reject' && !note) throw new HttpError(400, '拒绝申请时请填写原因', 'NOTE_REQUIRED');
  if (action === 'complete' && !note) throw new HttpError(400, '请填写交接备注', 'NOTE_REQUIRED');
  const nextStatus = { review: 'REVIEWING', interview: 'INTERVIEW', approve: 'APPROVED', reject: 'REJECTED', complete: 'COMPLETED', cancel: 'CANCELLED' }[action];
  db.exec('BEGIN');
  try {
    if (action === 'approve') {
      const changed = db.prepare("UPDATE pets SET status='RESERVED',updated_at=? WHERE id=? AND status='AVAILABLE'").run(now, pet.id);
      if (Number(changed.changes) !== 1) throw new HttpError(409, '该宠物已被其他申请锁定或不再可领养', 'PET_LOCKED');
    }
    if (action === 'complete') {
      db.prepare("UPDATE pets SET status='ADOPTED',updated_at=? WHERE id=?").run(now, pet.id);
    }
    if (action === 'cancel' && ['APPROVED'].includes(row.status)) {
      db.prepare("UPDATE pets SET status='AVAILABLE',updated_at=? WHERE id=? AND status='RESERVED'").run(now, pet.id);
    }
    db.prepare(`UPDATE applications SET status=?,review_note=?,reviewed_by=?,reviewed_at=?,completed_at=?,updated_at=? WHERE id=?`)
      .run(nextStatus, note || row.review_note || '', u.id, now, action === 'complete' ? now : row.completed_at, now, row.id);
    db.prepare('INSERT INTO application_logs (application_id,from_status,to_status,operator_id,note,created_at) VALUES (?,?,?,?,?,?)')
      .run(row.id, row.status, nextStatus, u.id, note || actionLabel(action), now);
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; }
  const title = {
    review: '申请已进入审核', interview: '申请进入见面沟通', approve: '申请已通过', reject: '申请未通过',
    complete: '领养已完成', cancel: '申请已取消',
  }[action];
  const bodyText = action === 'reject' ? `「${pet.name}」的申请未通过：${note}` : `「${pet.name}」${action === 'complete' ? '已完成领养交接' : '的申请状态已更新'}`;
  notify(db, row.applicant_id, title, bodyText, '#/me/applications');
  if (action === 'cancel') notify(db, pet.owner_id, '申请已取消', `「${pet.name}」的领养申请已取消。`, '#/org/applications');
  audit(db, u.id, `APPLICATION_${nextStatus}`, 'APPLICATION', row.id, `${pet.name}：${note || actionLabel(action)}`);
  return appView(db, appRow(db, row.id));
}, { auth: true });

route('POST', '/api/applications/:id/follow-ups', async ({ db, user, params, body }) => {
  const u = auth({ user }, ['INSTITUTION', 'ADMIN']);
  const row = appRow(db, params.id);
  if (!row) throw new HttpError(404, '申请不存在', 'NOT_FOUND');
  const pet = db.prepare('SELECT * FROM pets WHERE id=?').get(row.pet_id);
  if (u.role !== 'ADMIN' && pet.owner_id !== u.id) throw new HttpError(403, '只能回访自己机构的领养记录', 'FORBIDDEN');
  if (row.status !== 'COMPLETED') throw new HttpError(409, '只有已完成的领养才能新增回访', 'NOT_COMPLETED');
  const followDate = dateOnly(body.followDate, '回访日期');
  const method = requireEnum(body.method, ['PHONE', 'WECHAT', 'VISIT', 'OTHER'], '回访方式');
  const conditionNote = requireString(body.conditionNote, '回访情况', { min: 5, max: 1000 });
  const nextDate = body.nextDate ? dateOnly(body.nextDate, '下次回访日期') : null;
  const now = new Date().toISOString();
  const info = db.prepare(`INSERT INTO follow_ups (application_id,follow_date,method,condition_note,next_date,created_by,created_at)
    VALUES (?,?,?,?,?,?,?)`).run(row.id, followDate, method, conditionNote, nextDate, u.id, now);
  notify(db, row.applicant_id, '收到一条领养回访', `机构记录了「${pet.name}」的回访情况，感谢你的配合。`, '#/me/applications');
  audit(db, u.id, 'FOLLOW_UP_CREATE', 'APPLICATION', row.id, `新增「${pet.name}」回访记录`);
  return { id: Number(info.lastInsertRowid), followDate, method, conditionNote, nextDate };
}, { auth: true });

// ---------------------------------------------------------------------------
// Public stats, articles
// ---------------------------------------------------------------------------
route('GET', '/api/stats/public', async ({ db }) => {
  const adopted = Number(db.prepare("SELECT COUNT(*) AS c FROM pets WHERE status='ADOPTED'").get().c);
  const available = Number(db.prepare("SELECT COUNT(*) AS c FROM pets WHERE status='AVAILABLE'").get().c);
  const orgs = Number(db.prepare("SELECT COUNT(*) AS c FROM users WHERE role='INSTITUTION' AND status='ACTIVE' AND org_verified=1").get().c);
  const followups = Number(db.prepare('SELECT COUNT(*) AS c FROM follow_ups').get().c);
  const applications = Number(db.prepare('SELECT COUNT(*) AS c FROM applications').get().c);
  const completed = Number(db.prepare("SELECT COUNT(*) AS c FROM applications WHERE status='COMPLETED'").get().c);
  const species = db.prepare(`SELECT species, COUNT(*) AS count FROM pets WHERE status IN ('AVAILABLE','RESERVED','ADOPTED') GROUP BY species`).all();
  const districts = db.prepare(`SELECT district, COUNT(*) AS count FROM pets WHERE status='AVAILABLE' GROUP BY district ORDER BY count DESC LIMIT 10`).all();
  return { adopted, available, orgs, followups, applications, completed, successRate: applications ? Math.round(completed / applications * 100) : 0, species, districts };
});

route('GET', '/api/articles', async ({ db, query }) => {
  const type = query.get('type');
  const where = ["a.status='PUBLISHED'"];
  const params = [];
  if (['GUIDE', 'STORY', 'NEWS'].includes(type)) { where.push('type=?'); params.push(type); }
  const rows = db.prepare(`SELECT a.*, u.nickname AS author_name FROM articles a JOIN users u ON u.id=a.author_id
    WHERE ${where.join(' AND ')} ORDER BY a.published_at DESC,a.id DESC`).all(...params);
  return rows.map(articleView);
});

route('GET', '/api/articles/:slug', async ({ db, params, user }) => {
  const row = db.prepare(`SELECT a.*, u.nickname AS author_name FROM articles a JOIN users u ON u.id=a.author_id WHERE a.slug=?`).get(params.slug);
  if (!row) throw new HttpError(404, '文章不存在', 'NOT_FOUND');
  if (row.status !== 'PUBLISHED' && (!user || user.role !== 'ADMIN')) throw new HttpError(404, '文章不存在', 'NOT_FOUND');
  return articleView(row);
});

// ---------------------------------------------------------------------------
// Org
// ---------------------------------------------------------------------------
route('GET', '/api/org/pets', async ({ db, user }) => {
  const u = auth({ user }, ['INSTITUTION', 'ADMIN']);
  const rows = u.role === 'ADMIN'
    ? db.prepare(`SELECT p.*, u.nickname AS owner_name, u.org_name, u.org_city, u.org_district, u.org_street, u.org_verified, u.avatar_color AS owner_color,
        (SELECT COUNT(*) FROM favorites f WHERE f.pet_id=p.id) AS favorite_count,
        (SELECT COUNT(*) FROM applications a WHERE a.pet_id=p.id AND a.status IN ('SUBMITTED','REVIEWING','INTERVIEW','APPROVED')) AS application_count
      FROM pets p JOIN users u ON u.id=p.owner_id ORDER BY p.id DESC`).all()
    : db.prepare(`SELECT p.*, u.nickname AS owner_name, u.org_name, u.org_city, u.org_district, u.org_street, u.org_verified, u.avatar_color AS owner_color,
        (SELECT COUNT(*) FROM favorites f WHERE f.pet_id=p.id) AS favorite_count,
        (SELECT COUNT(*) FROM applications a WHERE a.pet_id=p.id AND a.status IN ('SUBMITTED','REVIEWING','INTERVIEW','APPROVED')) AS application_count
      FROM pets p JOIN users u ON u.id=p.owner_id WHERE p.owner_id=? ORDER BY p.id DESC`).all(u.id);
  return rows.map(petView);
}, { auth: true });

route('GET', '/api/org/stats', async ({ db, user }) => {
  const u = auth({ user }, ['INSTITUTION', 'ADMIN']);
  const ownerSql = u.role === 'ADMIN' ? '' : 'WHERE p.owner_id=?';
  const params = u.role === 'ADMIN' ? [] : [u.id];
  const petCount = Number(db.prepare(`SELECT COUNT(*) AS c FROM pets p ${ownerSql}`).get(...params).c);
  const available = Number(db.prepare(`SELECT COUNT(*) AS c FROM pets p ${ownerSql ? ownerSql + ' AND' : 'WHERE'} p.status='AVAILABLE'`).get(...params).c);
  const adopted = Number(db.prepare(`SELECT COUNT(*) AS c FROM pets p ${ownerSql ? ownerSql + ' AND' : 'WHERE'} p.status='ADOPTED'`).get(...params).c);
  const pending = Number(db.prepare(`SELECT COUNT(*) AS c FROM pets p ${ownerSql ? ownerSql + ' AND' : 'WHERE'} p.status='PENDING'`).get(...params).c);
  const apps = Number(db.prepare(`SELECT COUNT(*) AS c FROM applications a JOIN pets p ON p.id=a.pet_id ${ownerSql}`).get(...params).c);
  const activeApps = Number(db.prepare(`SELECT COUNT(*) AS c FROM applications a JOIN pets p ON p.id=a.pet_id ${ownerSql ? ownerSql + ' AND' : 'WHERE'} a.status IN ('SUBMITTED','REVIEWING','INTERVIEW','APPROVED')`).get(...params).c);
  const followups = Number(db.prepare(`SELECT COUNT(*) AS c FROM follow_ups f JOIN applications a ON a.id=f.application_id JOIN pets p ON p.id=a.pet_id ${ownerSql}`).get(...params).c);
  const recent = db.prepare(`SELECT a.* FROM applications a JOIN pets p ON p.id=a.pet_id ${ownerSql} ORDER BY a.id DESC LIMIT 6`).all(...params).map((r) => appView(db, r));
  return { petCount, available, adopted, pending, apps, activeApps, followups, recent };
}, { auth: true });

// ---------------------------------------------------------------------------
// Reports
// ---------------------------------------------------------------------------
route('POST', '/api/reports', async ({ db, user, body }) => {
  const u = auth({ user });
  const targetType = requireEnum(body.targetType, ['PET', 'USER', 'ARTICLE'], '举报对象类型');
  const targetId = Number(body.targetId);
  if (!Number.isInteger(targetId) || targetId <= 0) throw new HttpError(400, '举报对象不合法', 'VALIDATION_ERROR');
  if (targetType === 'USER' && targetId === u.id) throw new HttpError(400, '不能举报自己', 'SELF_REPORT');
  const table = { PET: 'pets', USER: 'users', ARTICLE: 'articles' }[targetType];
  if (!db.prepare(`SELECT 1 FROM ${table} WHERE id=?`).get(targetId)) throw new HttpError(404, '举报对象不存在', 'NOT_FOUND');
  if (targetType === 'PET') {
    const pet = db.prepare('SELECT owner_id FROM pets WHERE id=?').get(targetId);
    if (pet.owner_id === u.id) throw new HttpError(400, '不能举报自己的宠物', 'SELF_REPORT');
  }
  if (db.prepare("SELECT 1 FROM reports WHERE reporter_id=? AND target_type=? AND target_id=? AND status='PENDING'").get(u.id, targetType, targetId)) {
    throw new HttpError(409, '你已提交过针对该对象的举报，请等待处理', 'DUPLICATE_REPORT');
  }
  const reasonType = requireString(body.reasonType, '举报原因', { max: 30 });
  const description = requireString(body.description, '举报说明', { min: 10, max: 1000 });
  const now = new Date().toISOString();
  const info = db.prepare(`INSERT INTO reports (reporter_id,target_type,target_id,reason_type,description,status,created_at)
    VALUES (?,?,?,?,?, 'PENDING', ?)`).run(u.id, targetType, targetId, reasonType, description, now);
  const id = Number(info.lastInsertRowid);
  for (const a of db.prepare("SELECT id FROM users WHERE role='ADMIN'").all()) notify(db, a.id, '新的举报', `收到一条${targetType === 'PET' ? '宠物' : targetType === 'USER' ? '用户' : '文章'}举报，请处理。`, '#/admin/reports');
  audit(db, u.id, 'REPORT_CREATE', 'REPORT', id, `举报 ${targetType}#${targetId}：${reasonType}`);
  return { id, status: 'PENDING' };
}, { auth: true });

// ---------------------------------------------------------------------------
// Admin: stats, pets, reports, users, articles, logs
// ---------------------------------------------------------------------------
route('GET', '/api/admin/stats', async ({ db, user }) => {
  auth({ user }, ['ADMIN']);
  const q = (sql) => Number(db.prepare(sql).get().c);
  const stats = {
    users: q('SELECT COUNT(*) AS c FROM users'),
    orgs: q("SELECT COUNT(*) AS c FROM users WHERE role='INSTITUTION'"),
    pets: q('SELECT COUNT(*) AS c FROM pets'),
    available: q("SELECT COUNT(*) AS c FROM pets WHERE status='AVAILABLE'"),
    adopted: q("SELECT COUNT(*) AS c FROM pets WHERE status='ADOPTED'"),
    pendingPets: q("SELECT COUNT(*) AS c FROM pets WHERE status='PENDING'"),
    applications: q('SELECT COUNT(*) AS c FROM applications'),
    activeApplications: q("SELECT COUNT(*) AS c FROM applications WHERE status IN ('SUBMITTED','REVIEWING','INTERVIEW','APPROVED')"),
    completedApplications: q("SELECT COUNT(*) AS c FROM applications WHERE status='COMPLETED'"),
    pendingReports: q("SELECT COUNT(*) AS c FROM reports WHERE status='PENDING'"),
    pendingOrgs: q("SELECT COUNT(*) AS c FROM users WHERE role='INSTITUTION' AND org_verified=0"),
    followups: q('SELECT COUNT(*) AS c FROM follow_ups'),
    adoptionRate: 0,
    species: db.prepare("SELECT species,COUNT(*) AS count FROM pets GROUP BY species").all(),
    petStatus: db.prepare('SELECT status,COUNT(*) AS count FROM pets GROUP BY status').all(),
    monthly: db.prepare(`SELECT substr(created_at,1,7) AS month, COUNT(*) AS count FROM applications GROUP BY month ORDER BY month DESC LIMIT 6`).all().reverse(),
    recentAudit: db.prepare('SELECT l.*,u.nickname AS actor_name FROM audit_logs l LEFT JOIN users u ON u.id=l.actor_id ORDER BY l.id DESC LIMIT 8').all(),
    pendingPetList: db.prepare("SELECT p.id,p.name,p.species,p.cover_url,p.created_at,u.nickname AS owner_name FROM pets p JOIN users u ON u.id=p.owner_id WHERE p.status='PENDING' ORDER BY p.id DESC LIMIT 5").all(),
  };
  stats.adoptionRate = stats.applications ? Math.round(stats.completedApplications / stats.applications * 100) : 0;
  stats.todoTotal = stats.pendingPets + stats.pendingReports + stats.pendingOrgs;
  return stats;
}, { auth: true });

route('GET', '/api/admin/pets', async ({ db, user, query }) => {
  auth({ user }, ['ADMIN']);
  const where = [];
  const params = [];
  if (PET_STATUS.includes(query.get('status'))) { where.push('p.status=?'); params.push(query.get('status')); }
  const q = (query.get('q') || '').trim();
  if (q) { where.push('(p.name LIKE ? OR u.nickname LIKE ?)'); params.push(`%${q}%`, `%${q}%`); }
  const rows = db.prepare(`SELECT p.*, u.nickname AS owner_name, u.org_name, u.org_city, u.org_district, u.org_street, u.org_verified, u.avatar_color AS owner_color,
      (SELECT COUNT(*) FROM favorites f WHERE f.pet_id=p.id) AS favorite_count,
      (SELECT COUNT(*) FROM applications a WHERE a.pet_id=p.id AND a.status IN ('SUBMITTED','REVIEWING','INTERVIEW','APPROVED')) AS application_count
    FROM pets p JOIN users u ON u.id=p.owner_id ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY p.id DESC`).all(...params);
  return rows.map(petView);
}, { auth: true });

route('POST', '/api/admin/pets/:id/audit', async ({ db, user, params, body }) => {
  const u = auth({ user }, ['ADMIN']);
  const row = db.prepare('SELECT * FROM pets WHERE id=?').get(Number(params.id));
  if (!row) throw new HttpError(404, '宠物不存在', 'NOT_FOUND');
  const action = requireEnum(body.action, ['APPROVE', 'REJECT', 'OFF_SHELF'], '审核动作');
  const note = optionalString(body.note, '审核意见', { max: 500 });
  if (action === 'REJECT' && !note) throw new HttpError(400, '驳回时请填写原因', 'NOTE_REQUIRED');
  const next = action === 'APPROVE' ? 'AVAILABLE' : action === 'REJECT' ? 'REJECTED' : 'OFF_SHELF';
  if (!['PENDING', 'AVAILABLE', 'RESERVED'].includes(row.status)) throw new HttpError(409, '当前状态不能执行该审核', 'INVALID_TRANSITION');
  const now = new Date().toISOString();
  db.prepare('UPDATE pets SET status=?,published_at=COALESCE(published_at,?),updated_at=? WHERE id=?').run(next, next === 'AVAILABLE' ? now : null, now, row.id);
  audit(db, u.id, `PET_${action}`, 'PET', row.id, `${action === 'APPROVE' ? '通过' : action === 'REJECT' ? '驳回' : '下架'}宠物「${row.name}」${note ? '：' + note : ''}`);
  notify(db, row.owner_id, '宠物审核结果', `「${row.name}」${next === 'AVAILABLE' ? '已通过审核，正式公开' : next === 'REJECTED' ? `被驳回：${note}` : '已被下架'}。`, '#/org/pets');
  return petDetail(db, row.id, u);
}, { auth: true });

route('GET', '/api/admin/reports', async ({ db, user, query }) => {
  auth({ user }, ['ADMIN']);
  const where = [];
  const params = [];
  if (['PENDING', 'ACCEPTED', 'REJECTED'].includes(query.get('status'))) { where.push('r.status=?'); params.push(query.get('status')); }
  const rows = db.prepare(`SELECT r.*, u.nickname AS reporter_name,
      CASE r.target_type WHEN 'PET' THEN (SELECT name FROM pets WHERE id=r.target_id) WHEN 'USER' THEN (SELECT nickname FROM users WHERE id=r.target_id) ELSE (SELECT title FROM articles WHERE id=r.target_id) END AS target_name
    FROM reports r JOIN users u ON u.id=r.reporter_id ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY r.id DESC`).all(...params);
  return rows.map((r) => ({
    id: r.id, targetType: r.target_type, targetId: r.target_id, targetName: r.target_name, reasonType: r.reason_type,
    description: r.description, status: r.status, reporterName: r.reporter_name, handleNote: r.handle_note,
    handledAt: r.handled_at, createdAt: r.created_at,
  }));
}, { auth: true });

route('POST', '/api/admin/reports/:id/handle', async ({ db, user, params, body }) => {
  const u = auth({ user }, ['ADMIN']);
  const row = db.prepare('SELECT * FROM reports WHERE id=?').get(Number(params.id));
  if (!row) throw new HttpError(404, '举报不存在', 'NOT_FOUND');
  if (row.status !== 'PENDING') throw new HttpError(409, '该举报已处理', 'ALREADY_HANDLED');
  const action = requireEnum(body.action, ['ACCEPT', 'REJECT'], '处理动作');
  const note = requireString(body.note, '处理意见', { min: 2, max: 500 });
  const now = new Date().toISOString();
  db.exec('BEGIN');
  try {
    db.prepare('UPDATE reports SET status=?,handled_by=?,handle_note=?,handled_at=? WHERE id=?')
      .run(action === 'ACCEPT' ? 'ACCEPTED' : 'REJECTED', u.id, note, now, row.id);
    if (action === 'ACCEPT' && row.target_type === 'PET') {
      db.prepare("UPDATE pets SET status='OFF_SHELF',updated_at=? WHERE id=?").run(now, row.target_id);
    }
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; }
  audit(db, u.id, action === 'ACCEPT' ? 'REPORT_ACCEPT' : 'REPORT_REJECT', 'REPORT', row.id, note);
  notify(db, row.reporter_id, '举报处理结果', `你的举报已${action === 'ACCEPT' ? '受理' : '驳回'}：${note}`, '#/me');
  return { id: row.id, status: action === 'ACCEPT' ? 'ACCEPTED' : 'REJECTED', handleNote: note };
}, { auth: true });

route('GET', '/api/admin/users', async ({ db, user, query }) => {
  auth({ user }, ['ADMIN']);
  const where = [];
  const params = [];
  const q = (query.get('q') || '').trim();
  if (q) { where.push('(username LIKE ? OR nickname LIKE ? OR org_name LIKE ?)'); params.push(`%${q}%`, `%${q}%`, `%${q}%`); }
  if (['USER', 'INSTITUTION', 'ADMIN'].includes(query.get('role'))) { where.push('role=?'); params.push(query.get('role')); }
  if (['ACTIVE', 'DISABLED'].includes(query.get('status'))) { where.push('status=?'); params.push(query.get('status')); }
  const rows = db.prepare(`SELECT * FROM users ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY id`).all(...params);
  return rows.map((u) => ({
    ...userView(u),
    petCount: Number(db.prepare('SELECT COUNT(*) AS c FROM pets WHERE owner_id=?').get(u.id).c),
    applicationCount: Number(db.prepare('SELECT COUNT(*) AS c FROM applications WHERE applicant_id=?').get(u.id).c),
  }));
}, { auth: true });

route('PATCH', '/api/admin/users/:id/status', async ({ db, user, params, body }) => {
  const u = auth({ user }, ['ADMIN']);
  const target = db.prepare('SELECT * FROM users WHERE id=?').get(Number(params.id));
  if (!target) throw new HttpError(404, '用户不存在', 'NOT_FOUND');
  if (target.id === u.id) throw new HttpError(400, '不能停用自己的账号', 'SELF_DISABLE');
  const status = requireEnum(body.status, ['ACTIVE', 'DISABLED'], '账号状态');
  db.prepare('UPDATE users SET status=?,updated_at=? WHERE id=?').run(status, new Date().toISOString(), target.id);
  if (status === 'DISABLED') db.prepare('DELETE FROM sessions WHERE user_id=?').run(target.id);
  audit(db, u.id, status === 'DISABLED' ? 'USER_DISABLE' : 'USER_ENABLE', 'USER', target.id, `${status === 'DISABLED' ? '停用' : '启用'}账号 ${target.username}`);
  return { id: target.id, status };
}, { auth: true });

route('PATCH', '/api/admin/users/:id/verify', async ({ db, user, params, body }) => {
  const u = auth({ user }, ['ADMIN']);
  const target = db.prepare('SELECT * FROM users WHERE id=?').get(Number(params.id));
  if (!target) throw new HttpError(404, '用户不存在', 'NOT_FOUND');
  if (target.role !== 'INSTITUTION') throw new HttpError(400, '只有机构账号可以认证', 'NOT_INSTITUTION');
  const verified = body.verified !== false;
  db.prepare('UPDATE users SET org_verified=?,updated_at=? WHERE id=?').run(verified ? 1 : 0, new Date().toISOString(), target.id);
  audit(db, u.id, verified ? 'ORG_VERIFY' : 'ORG_UNVERIFY', 'USER', target.id, `${verified ? '认证' : '取消认证'}机构 ${target.org_name}`);
  if (verified) notify(db, target.id, '机构认证通过', '你的机构资料已通过平台认证，主页会展示认证徽章。', '#/org');
  return { id: target.id, orgVerified: verified };
}, { auth: true });

route('GET', '/api/admin/articles', async ({ db, user }) => {
  auth({ user }, ['ADMIN']);
  return db.prepare(`SELECT a.*,u.nickname AS author_name FROM articles a JOIN users u ON u.id=a.author_id ORDER BY a.id DESC`).all().map(articleView);
}, { auth: true });

route('POST', '/api/admin/articles', async ({ db, user, body }) => {
  const u = auth({ user }, ['ADMIN']);
  const title = requireString(body.title, '标题', { max: 100 });
  const summary = requireString(body.summary, '摘要', { max: 300 });
  const content = requireString(body.content, '正文', { min: 20, max: 20000 });
  const type = requireEnum(body.type || 'GUIDE', ['GUIDE', 'STORY', 'NEWS'], '文章类型');
  const status = body.status === 'DRAFT' ? 'DRAFT' : 'PUBLISHED';
  const slug = optionalString(body.slug, 'slug', { max: 80 }) || `article-${Date.now().toString(36)}`;
  if (db.prepare('SELECT 1 FROM articles WHERE slug=?').get(slug)) throw new HttpError(409, 'slug 已存在', 'SLUG_TAKEN');
  const now = new Date().toISOString();
  const info = db.prepare(`INSERT INTO articles (title,slug,cover_url,summary,content,type,status,author_id,published_at,created_at,updated_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?)`).run(title, slug, body.coverUrl || '/assets/pets/pet-01.svg', summary, content, type, status, u.id,
    status === 'PUBLISHED' ? now : null, now, now);
  audit(db, u.id, 'ARTICLE_CREATE', 'ARTICLE', Number(info.lastInsertRowid), title);
  return { id: Number(info.lastInsertRowid), slug };
}, { auth: true });

route('PUT', '/api/admin/articles/:id', async ({ db, user, params, body }) => {
  const u = auth({ user }, ['ADMIN']);
  const row = db.prepare('SELECT * FROM articles WHERE id=?').get(Number(params.id));
  if (!row) throw new HttpError(404, '文章不存在', 'NOT_FOUND');
  const title = body.title === undefined ? row.title : requireString(body.title, '标题', { max: 100 });
  const summary = body.summary === undefined ? row.summary : requireString(body.summary, '摘要', { max: 300 });
  const content = body.content === undefined ? row.content : requireString(body.content, '正文', { min: 20, max: 20000 });
  const type = body.type === undefined ? row.type : requireEnum(body.type, ['GUIDE', 'STORY', 'NEWS'], '文章类型');
  const status = body.status === undefined ? row.status : requireEnum(body.status, ['DRAFT', 'PUBLISHED', 'OFFLINE'], '文章状态');
  const now = new Date().toISOString();
  db.prepare('UPDATE articles SET title=?,summary=?,content=?,type=?,status=?,cover_url=?,published_at=?,updated_at=? WHERE id=?')
    .run(title, summary, content, type, status, body.coverUrl || row.cover_url, status === 'PUBLISHED' ? (row.published_at || now) : row.published_at, now, row.id);
  audit(db, u.id, 'ARTICLE_EDIT', 'ARTICLE', row.id, title);
  return { id: row.id };
}, { auth: true });

route('PATCH', '/api/admin/articles/:id/status', async ({ db, user, params, body }) => {
  const u = auth({ user }, ['ADMIN']);
  const row = db.prepare('SELECT * FROM articles WHERE id=?').get(Number(params.id));
  if (!row) throw new HttpError(404, '文章不存在', 'NOT_FOUND');
  const status = requireEnum(body.status, ['PUBLISHED', 'OFFLINE', 'DRAFT'], '文章状态');
  db.prepare('UPDATE articles SET status=?,published_at=COALESCE(published_at,?),updated_at=? WHERE id=?')
    .run(status, status === 'PUBLISHED' ? new Date().toISOString() : null, new Date().toISOString(), row.id);
  audit(db, u.id, `ARTICLE_${status}`, 'ARTICLE', row.id, row.title);
  return { id: row.id, status };
}, { auth: true });

route('GET', '/api/admin/audit-logs', async ({ db, user }) => {
  auth({ user }, ['ADMIN']);
  return db.prepare('SELECT l.*,u.nickname AS actor_name FROM audit_logs l LEFT JOIN users u ON u.id=l.actor_id ORDER BY l.id DESC LIMIT 100').all()
    .map((l) => ({ id: l.id, action: l.action, targetType: l.target_type, targetId: l.target_id, detail: l.detail, actorName: l.actor_name, createdAt: l.created_at }));
}, { auth: true });

// ---------------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------------
route('GET', '/api/me/notifications', async ({ db, user }) => {
  const u = auth({ user });
  return db.prepare('SELECT * FROM notifications WHERE user_id=? ORDER BY id DESC LIMIT 30').all(u.id)
    .map((n) => ({ id: n.id, title: n.title, body: n.body, link: n.link, isRead: Boolean(n.is_read), createdAt: n.created_at }));
}, { auth: true });

route('POST', '/api/me/notifications/:id/read', async ({ db, user, params }) => {
  const u = auth({ user });
  db.prepare('UPDATE notifications SET is_read=1 WHERE id=? AND user_id=?').run(Number(params.id), u.id);
  return { read: true };
}, { auth: true });

route('POST', '/api/me/notifications/read-all', async ({ db, user }) => {
  const u = auth({ user });
  db.prepare('UPDATE notifications SET is_read=1 WHERE user_id=?').run(u.id);
  return { read: true };
}, { auth: true });

// ---------------------------------------------------------------------------
// Export dispatcher
// ---------------------------------------------------------------------------
export async function handleApi(ctx) {
  const matched = matchRoute(ctx.req.method, ctx.pathname);
  if (!matched) throw new HttpError(404, '接口不存在', 'NOT_FOUND');
  if (matched.auth && !ctx.user) throw new HttpError(401, '请先登录', 'UNAUTHORIZED');
  if (matched.roles && ctx.user && !matched.roles.includes(ctx.user.role)) throw new HttpError(403, '没有权限执行此操作', 'FORBIDDEN');
  ctx.params = matched.params;
  return matched.handler(ctx);
}

function validatePet(body, { partial = false, current = null } = {}) {
  const value = (key, fn) => (partial && body[key] === undefined ? fn(current[toDbKey(key)]) : fn(body[key]));
  const name = partial && body.name === undefined ? current.name : requireString(body.name, '宠物名称', { max: 30 });
  const species = partial && body.species === undefined ? current.species : requireEnum(body.species, ['CAT', 'DOG'], '宠物种类');
  const breed = partial && body.breed === undefined ? current.breed : optionalString(body.breed, '品种', { max: 40 });
  const sex = partial && body.sex === undefined ? current.sex : requireEnum(body.sex, ['MALE', 'FEMALE'], '性别');
  const ageMonth = partial && body.ageMonth === undefined ? current.age_month : Number(body.ageMonth);
  if (!Number.isFinite(ageMonth) || ageMonth < 1 || ageMonth > 300) throw new HttpError(400, '年龄需在 1—300 个月之间', 'VALIDATION_ERROR', { field: 'ageMonth' });
  const size = partial && body.size === undefined ? current.size : requireEnum(body.size, ['SMALL', 'MEDIUM', 'LARGE'], '体型');
  const city = '合肥市';
  const district = partial && body.district === undefined ? current.district : requireString(body.district, '所在行政区', { max: 20 });
  const street = partial && body.street === undefined ? current.street : requireString(body.street, '所在街道/镇', { max: 30 });
  const description = partial && body.description === undefined ? current.description : requireString(body.description, '宠物故事', { min: 20, max: 3000 });
  const requirements = partial && body.requirements === undefined ? current.requirements : optionalString(body.requirements, '领养要求', { max: 1500 });
  let images = current ? [] : [];
  if (Array.isArray(body.images)) {
    images = body.images.map((u) => String(u).trim()).filter(Boolean);
    if (images.length < 1 || images.length > 6) throw new HttpError(400, '请上传 1—6 张宠物图片', 'VALIDATION_ERROR', { field: 'images' });
    for (const url of images) {
      if (!/^\/uploads\/[\w.-]+$/.test(url) && !/^\/assets\/pets\/[\w.-]+$/.test(url)) {
        throw new HttpError(400, '图片地址不合法，请重新上传', 'VALIDATION_ERROR', { field: 'images' });
      }
    }
  } else if (!partial) {
    throw new HttpError(400, '请至少上传一张宠物图片', 'VALIDATION_ERROR', { field: 'images' });
  } else {
    images = dbImageList(current);
  }
  let healthRecords = [];
  if (Array.isArray(body.healthRecords)) {
    healthRecords = body.healthRecords.slice(0, 20).map((h, i) => ({
      type: requireEnum(h.type || 'OTHER', ['VACCINE', 'DEWORM', 'NEUTER', 'CHECKUP', 'OTHER'], `健康记录${i + 1}类型`),
      date: dateOnly(h.recordDate || h.date, `健康记录${i + 1}日期`),
      title: requireString(h.title, `健康记录${i + 1}标题`, { max: 80 }),
      desc: optionalString(h.description, `健康记录${i + 1}说明`, { max: 500 }),
      next: h.nextDueDate ? dateOnly(h.nextDueDate, `健康记录${i + 1}下次日期`) : null,
    }));
  }
  return { name, species, breed, sex, ageMonth, size, city, district, street, description, requirements, images, healthRecords };
}

function dbImageList(current) {
  if (!current) return [];
  return [];
}

function saveHealth(db, petId, records) {
  for (const h of records || []) {
    db.prepare(`INSERT INTO health_records (pet_id,type,record_date,title,description,next_due_date,created_at)
      VALUES (?,?,?,?,?,?,?)`).run(petId, h.type, h.date, h.title, h.desc, h.next, new Date().toISOString());
  }
}

function actionLabel(action) {
  return { review: '开始审核申请', interview: '进入见面沟通', approve: '审核通过', reject: '审核拒绝', complete: '确认交接完成', cancel: '取消申请' }[action] || action;
}

const loginBuckets = new Map();
