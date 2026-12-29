import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
import Batch from '../models/Batch.js';
import Department from '../models/Department.js';
import MentorRequest from '../models/MentorRequest.js';
import User from '../models/User.js';
import WebsiteContent from '../models/WebsiteContent.js';
import { validateAdminPasswordInput, validateAdminProfileInput } from '../utils/adminProfile.js';
import { formatPodMentees } from '../utils/reportFormatting.js';

const TEAM_ROLES = ['coordinator', 'hod', 'tutor', 'faculty_coordinator', 'program_coordinator'];
const REPORTS = new Set(['mentors', 'mentees', 'pods', 'program-team']);
const CONTENT_SECTIONS = new Set(['banner', 'about', 'program', 'announcement', 'pillars', 'frameworks', 'journey', 'other']);
const MASTER_USER_FIELDS = {
  departments: ['profile.studyDepartment', 'profile.dept', 'profile.assignedDepartment'],
  batches: ['profile.batch', 'profile.year'],
};
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const idOf = (document) => document._id.toString();
const publicAdminUser = (user) => ({
  id: user.id,
  role: user.role,
  name: user.name,
  email: user.email,
  profile: user.profile,
  resume: null,
});
const publicMaster = (document) => ({
  id: idOf(document),
  name: document.name,
  status: document.status,
  createdAt: document.createdAt,
  updatedAt: document.updatedAt,
});
const publicContent = (document) => ({
  id: idOf(document),
  section: document.section,
  title: document.title,
  body: document.body,
  imageUrl: document.imageUrl,
  linkUrl: document.linkUrl,
  active: document.active,
  order: document.order,
  createdAt: document.createdAt,
  updatedAt: document.updatedAt,
});

function normalizeMasterInput(body, type) {
  const name = typeof body?.name === 'string' ? body.name.trim() : '';
  const maxLength = type === 'batches' ? 80 : 100;
  const status = body?.status === undefined ? 'active' : body.status;
  if (!name || name.length > maxLength) return { error: `Enter a name of 1–${maxLength} characters.` };
  if (!['active', 'inactive'].includes(status)) return { error: 'Choose an active or inactive status.' };
  return { value: { name, normalizedName: name.toLocaleLowerCase(), status } };
}

function databaseError(error, res, next) {
  if (error.code === 11000) return res.status(409).json({ message: 'An item with that name already exists.' });
  return next(error);
}

export async function updateAdminProfile(req, res, next) {
  try {
    const { value, error } = validateAdminProfileInput(req.body);
    if (error) return res.status(400).json({ message: error });
    const { name, email } = value;

    const user = await User.findById(req.auth.userId);
    if (!user || user.role !== 'admin') return res.status(404).json({ message: 'Admin profile not found.' });
    const emailInUse = await User.exists({ email, _id: { $ne: user._id } });
    if (emailInUse) return res.status(409).json({ message: 'That email address is already in use.' });

    user.name = name;
    user.email = email;
    user.loginIdentifiers = [email];
    user.profile = { ...(user.profile || {}), name, email };
    user.markModified('profile');
    await user.save();
    return res.json({ user: publicAdminUser(user) });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: 'That email address is already in use.' });
    return next(error);
  }
}

export async function updateAdminPassword(req, res, next) {
  try {
    const { value, error } = validateAdminPasswordInput(req.body);
    if (error) return res.status(400).json({ message: error });
    const { currentPassword, newPassword } = value;

    const user = await User.findById(req.auth.userId).select('+passwordHash');
    if (!user || user.role !== 'admin') return res.status(404).json({ message: 'Admin profile not found.' });
    if (!await bcrypt.compare(currentPassword, user.passwordHash)) {
      return res.status(400).json({ message: 'Your current password is incorrect.' });
    }

    user.passwordHash = await bcrypt.hash(newPassword, 12);
    user.passwordResetOtpHash = null;
    user.passwordResetOtpExpiresAt = null;
    user.passwordResetOtpAttempts = 0;
    user.passwordResetTokenHash = null;
    user.passwordResetTokenExpiresAt = null;
    user.passwordResetResendAvailableAt = null;
    await user.save();
    return res.json({ message: 'Password updated.' });
  } catch (error) {
    return next(error);
  }
}

export async function getDashboardStats(_req, res, next) {
  try {
    const [
      totalMentors,
      totalMentees,
      totalDepartments,
      totalBatches,
      totalProgramTeamMembers,
      approvedMentors,
      onHoldMentors,
      podGroups,
    ] = await Promise.all([
      User.countDocuments({ role: 'mentor' }),
      User.countDocuments({ role: { $in: ['mentee', 'student'] } }),
      Department.countDocuments(),
      Batch.countDocuments(),
      User.countDocuments({ role: { $in: TEAM_ROLES } }),
      User.countDocuments({ role: 'mentor', 'profile.approvalStatus': 'approved' }),
      User.countDocuments({ role: 'mentor', 'profile.approvalStatus': { $in: ['on_hold', 'rejected'] } }),
      MentorRequest.distinct('mentor', { status: 'accepted' }),
    ]);
    return res.json({
      stats: {
        totalMentors,
        totalMentees,
        totalPods: podGroups.length,
        totalDepartments,
        totalBatches,
        totalProgramTeamMembers,
        approvedMentors,
        onHoldMentors,
      },
    });
  } catch (error) {
    return next(error);
  }
}

function getUserReportRecord(user, type) {
  const profile = user.profile || {};
  const common = {
    id: idOf(user),
    name: profile.name || user.name,
    email: profile.email || user.email,
    createdAt: user.createdAt,
    profile,
  };
  if (type === 'mentors') {
    return {
      ...common,
      department: profile.studyDepartment || '',
      batch: profile.batch || '',
      status: profile.approvalStatus === 'rejected' ? 'on_hold' : profile.approvalStatus || 'pending',
      phone: profile.mobile || '',
      degree: profile.degree || '',
      organization: profile.org || profile.enterpriseName || '',
      industry: profile.industry || '',
    };
  }
  if (type === 'mentees') {
    return {
      ...common,
      department: profile.dept || '',
      batch: profile.batch || profile.year || '',
      roll: profile.roll || '',
      year: profile.year || '',
      tutor: profile.tutor || '',
    };
  }
  return {
    ...common,
    department: profile.assignedDepartment || profile.dept || '',
    batch: profile.batch || '',
    programRole: profile.programRole || user.role,
    staffId: profile.staffId || '',
  };
}

async function getPodReportRecords(filters) {
  const requests = await MentorRequest.find({ status: 'accepted' })
    .select('mentor mentee createdAt')
    .populate('mentor', 'name email profile createdAt')
    .populate('mentee', 'name email profile createdAt')
    .sort({ createdAt: -1 })
    .lean();
  const pods = new Map();
  for (const request of requests) {
    const mentor = request.mentor;
    const mentee = request.mentee;
    if (!mentor || !mentee) continue;
    const mentorProfile = mentor.profile || {};
    const menteeProfile = mentee.profile || {};
    const key = mentor._id.toString();
    if (!pods.has(key)) {
      pods.set(key, {
        id: key,
        name: mentorProfile.name || mentor.name,
        mentorEmail: mentorProfile.email || mentor.email,
        department: mentorProfile.studyDepartment || '',
        batch: mentorProfile.batch || '',
        mentorStatus: mentorProfile.approvalStatus === 'rejected' ? 'on_hold' : mentorProfile.approvalStatus || 'pending',
        menteeCount: 0,
        mentees: [],
      });
    }
    const pod = pods.get(key);
    pod.mentees.push({
      id: mentee._id.toString(),
      name: menteeProfile.name || mentee.name,
      email: menteeProfile.email || mentee.email,
      department: menteeProfile.dept || '',
      batch: menteeProfile.batch || menteeProfile.year || '',
      year: menteeProfile.year || '',
      roll: menteeProfile.roll || '',
    });
    pod.menteeCount += 1;
  }
  const query = filters.q ? new RegExp(escapeRegex(filters.q), 'i') : null;
  return [...pods.values()].filter((pod) => (
    (!filters.department || pod.department === filters.department || pod.mentees.some((mentee) => mentee.department === filters.department))
    && (!filters.batch || pod.batch === filters.batch || pod.mentees.some((mentee) => mentee.batch === filters.batch))
    && (!query || query.test([pod.name, pod.mentorEmail, ...pod.mentees.map((mentee) => `${mentee.name} ${mentee.email} ${mentee.roll}`)].join(' ')))
  ));
}

async function getReportRecords(type, filters = {}) {
  if (!REPORTS.has(type)) return null;
  if (type === 'pods') return getPodReportRecords(filters);
  const roleFilter = type === 'mentors'
    ? { role: 'mentor' }
    : type === 'mentees'
      ? { role: { $in: ['mentee', 'student'] } }
      : { role: { $in: TEAM_ROLES } };
  const profileDepartmentField = type === 'mentors' ? 'studyDepartment' : type === 'mentees' ? 'dept' : 'assignedDepartment';
  const and = [];
  if (filters.department) {
    and.push({
      $or: [
        { [`profile.${profileDepartmentField}`]: filters.department },
        ...(type === 'program-team' ? [{ 'profile.dept': filters.department }] : []),
      ],
    });
  }
  if (filters.batch) {
    and.push(type === 'mentees'
      ? { $or: [{ 'profile.batch': filters.batch }, { 'profile.year': filters.batch }] }
      : { 'profile.batch': filters.batch });
  }
  if (filters.q) {
    const query = new RegExp(escapeRegex(filters.q), 'i');
    and.push({
      $or: [
        { name: query },
        { email: query },
        { 'profile.name': query },
        { 'profile.email': query },
        { 'profile.roll': query },
        { 'profile.staffId': query },
        { 'profile.org': query },
        { 'profile.industry': query },
        { 'profile.mobile': query },
        { 'profile.studyDepartment': query },
        { 'profile.dept': query },
        { 'profile.programRole': query },
        { 'profile.batch': query },
        { 'profile.year': query },
      ],
    });
  }
  if (filters.status && type === 'mentors') {
    if (filters.status === 'pending') {
      and.push({
        $or: [
          { 'profile.approvalStatus': 'pending' },
          { 'profile.approvalStatus': { $exists: false } },
        ],
      });
    } else {
      const statuses = filters.status === 'on_hold' ? ['on_hold', 'rejected'] : [filters.status];
      and.push({ 'profile.approvalStatus': { $in: statuses } });
    }
  }
  const users = await User.find(and.length ? { ...roleFilter, $and: and } : roleFilter)
    .select('name email role profile createdAt')
    .sort({ name: 1, _id: 1 })
    .lean();
  return users.map((user) => getUserReportRecord(user, type));
}

export async function getReportFilterOptions(req, res, next) {
  try {
    const records = await getReportRecords(req.query.type);
    if (!records) return res.status(400).json({ message: 'Choose a valid report.' });
    const activeDepartments = await Department.find({ status: 'active' }).select('name').sort({ name: 1 }).lean();
    const activeBatches = await Batch.find({ status: 'active' }).select('name').sort({ name: 1 }).lean();
    const departments = new Set(activeDepartments.map((item) => item.name));
    const batches = new Set(activeBatches.map((item) => item.name));
    for (const record of records) {
      if (record.department) departments.add(record.department);
      if (record.batch) batches.add(record.batch);
      for (const mentee of record.mentees || []) {
        if (mentee.department) departments.add(mentee.department);
        if (mentee.batch) batches.add(mentee.batch);
      }
    }
    return res.json({
      departments: [...departments].sort((left, right) => left.localeCompare(right)),
      batches: [...batches].sort((left, right) => left.localeCompare(right)),
    });
  } catch (error) {
    return next(error);
  }
}

function reportFilters(req) {
  return {
    q: typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '',
    department: typeof req.query.department === 'string' ? req.query.department.trim().slice(0, 100) : '',
    batch: typeof req.query.batch === 'string' ? req.query.batch.trim().slice(0, 100) : '',
    status: typeof req.query.status === 'string' ? req.query.status : '',
  };
}

export async function listReport(req, res, next) {
  try {
    const records = await getReportRecords(req.params.type, reportFilters(req));
    if (!records) return res.status(404).json({ message: 'Choose a valid report.' });
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));
    const pages = Math.ceil(records.length / limit);
    return res.json({
      items: records.slice((page - 1) * limit, page * limit),
      pagination: { page, limit, total: records.length, pages },
    });
  } catch (error) {
    return next(error);
  }
}

export async function getReportRecord(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Choose a valid report record.' });
    const records = await getReportRecords(req.params.type);
    if (!records) return res.status(404).json({ message: 'Choose a valid report.' });
    const item = records.find((record) => record.id === req.params.id);
    if (!item) return res.status(404).json({ message: 'Report record not found.' });
    return res.json({ item });
  } catch (error) {
    return next(error);
  }
}

const REPORT_COLUMNS = {
  mentors: ['name', 'email', 'department', 'batch', 'status', 'phone', 'degree', 'organization', 'industry'],
  mentees: ['name', 'email', 'department', 'batch', 'roll', 'year', 'tutor'],
  pods: ['name', 'mentorEmail', 'department', 'batch', 'menteeCount', 'mentorStatus', 'mentees'],
  'program-team': ['name', 'email', 'department', 'batch', 'programRole', 'staffId'],
};

function flattenReportValue(value, key) {
  if (key === 'mentees') return formatPodMentees(value);
  return Array.isArray(value) ? value.map((item) => typeof item === 'object' ? item.name || item.email || '' : item).join('; ') : value ?? '';
}

export async function exportReport(req, res, next) {
  try {
    const records = await getReportRecords(req.params.type, reportFilters(req));
    if (!records) return res.status(404).json({ message: 'Choose a valid report.' });
    const columns = REPORT_COLUMNS[req.params.type];
    const format = req.query.format;
    if (format === 'xlsx') {
      const workbook = new ExcelJS.Workbook();
      const sheet = workbook.addWorksheet('Report');
      sheet.columns = columns.map((key) => ({
        header: key.replace(/([A-Z])/g, ' $1').replace(/^./, (letter) => letter.toUpperCase()),
        key,
        width: key === 'mentees' ? 48 : Math.min(36, Math.max(14, key.length + 4)),
        ...(key === 'mentees' ? { style: { alignment: { wrapText: true, vertical: 'top' } } } : {}),
      }));
      records.forEach((record) => {
        sheet.addRow(Object.fromEntries(columns.map((key) => [key, flattenReportValue(record[key], key)])));
      });
      sheet.getRow(1).font = { bold: true };
      const buffer = await workbook.xlsx.writeBuffer();
      res.set({
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${req.params.type}-report.xlsx"`,
      });
      return res.send(Buffer.from(buffer));
    }
    if (format !== 'pdf') return res.status(400).json({ message: 'Choose xlsx or pdf as the export format.' });
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${req.params.type}-report.pdf"`,
    });
    const document = new PDFDocument({ margin: 36, size: 'A4', layout: 'landscape' });
    document.pipe(res);
    document.fontSize(18).text(`${req.params.type.replace('-', ' ')} report`, { align: 'left' });
    document.moveDown();
    document.fontSize(8);
    records.forEach((record, index) => {
      const text = columns.map((column) => `${column}: ${flattenReportValue(record[column])}`).join('  |  ');
      document.text(text, { continued: false });
      document.moveDown(0.35);
      if (index < records.length - 1) document.moveTo(36, document.y).lineTo(806, document.y).strokeColor('#dddddd').stroke();
      if (document.y > 530 && index < records.length - 1) document.addPage();
    });
    document.end();
    return undefined;
  } catch (error) {
    return next(error);
  }
}

function getMasterModel(type) {
  return type === 'departments' ? Department : type === 'batches' ? Batch : null;
}

function masterUserMappingFilter(type, name) {
  return { $or: MASTER_USER_FIELDS[type].map((field) => ({ [field]: name })) };
}

async function isMasterMappedToUser(type, name) {
  return Boolean(await User.exists(masterUserMappingFilter(type, name)));
}

function mappedMasterError(type) {
  const singular = type === 'departments' ? 'department' : 'batch';
  return `This ${singular} is assigned to one or more users and cannot be edited or deleted.`;
}

export async function listMasters(req, res, next) {
  try {
    const Model = getMasterModel(req.params.type);
    if (!Model) return res.status(404).json({ message: 'Choose departments or batches.' });
    const query = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';
    const status = typeof req.query.status === 'string' ? req.query.status : '';
    const filter = {};
    if (query) filter.name = new RegExp(escapeRegex(query), 'i');
    if (['active', 'inactive'].includes(status)) filter.status = status;
    const items = await Model.find(filter).sort({ name: 1 }).lean();
    const names = items.map((item) => item.name);
    const mappedNames = names.length
      ? await Promise.all(MASTER_USER_FIELDS[req.params.type].map((field) => (
        User.distinct(field, { [field]: { $in: names } })
      )))
      : [];
    const usedNames = new Set(mappedNames.flat());
    return res.json({ items: items.map((item) => ({ ...publicMaster(item), inUse: usedNames.has(item.name) })) });
  } catch (error) {
    return next(error);
  }
}

export async function createMaster(req, res, next) {
  try {
    const Model = getMasterModel(req.params.type);
    if (!Model) return res.status(404).json({ message: 'Choose departments or batches.' });
    const { value, error } = normalizeMasterInput(req.body, req.params.type);
    if (error) return res.status(400).json({ message: error });
    const item = await Model.create(value);
    return res.status(201).json({ item: publicMaster(item) });
  } catch (error) {
    return databaseError(error, res, next);
  }
}

export async function updateMaster(req, res, next) {
  try {
    const Model = getMasterModel(req.params.type);
    if (!Model) return res.status(404).json({ message: 'Choose departments or batches.' });
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Choose a valid item.' });
    const { value, error } = normalizeMasterInput(req.body, req.params.type);
    if (error) return res.status(400).json({ message: error });
    const existing = await Model.findById(req.params.id);
    if (!existing) return res.status(404).json({ message: 'Item not found.' });
    if (await isMasterMappedToUser(req.params.type, existing.name)) {
      return res.status(409).json({ message: mappedMasterError(req.params.type) });
    }
    const item = await Model.findByIdAndUpdate(req.params.id, value, { new: true, runValidators: true });
    if (!item) return res.status(404).json({ message: 'Item not found.' });
    return res.json({ item: publicMaster(item) });
  } catch (error) {
    return databaseError(error, res, next);
  }
}

export async function deleteMaster(req, res, next) {
  try {
    const Model = getMasterModel(req.params.type);
    if (!Model) return res.status(404).json({ message: 'Choose departments or batches.' });
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Choose a valid item.' });
    const item = await Model.findById(req.params.id);
    if (!item) return res.status(404).json({ message: 'Item not found.' });
    if (await isMasterMappedToUser(req.params.type, item.name)) {
      return res.status(409).json({ message: mappedMasterError(req.params.type) });
    }
    await item.deleteOne();
    return res.json({ message: 'Item deleted.' });
  } catch (error) {
    return next(error);
  }
}

function normalizeContentInput(body) {
  if (!CONTENT_SECTIONS.has(body?.section)) return { error: 'Choose a valid website content section.' };
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  const textFields = ['body', 'imageUrl', 'linkUrl'];
  if (!title || title.length > 160) return { error: 'Enter a title of 1–160 characters.' };
  for (const field of textFields) {
    if (body[field] !== undefined && typeof body[field] !== 'string') return { error: `Enter valid ${field} text.` };
  }
  const content = Object.fromEntries(textFields.map((field) => [field, (body[field] || '').trim()]));
  if (content.body.length > 5000 || content.imageUrl.length > 2048 || content.linkUrl.length > 2048) {
    return { error: 'Website content exceeds the allowed length.' };
  }
  for (const field of ['imageUrl', 'linkUrl']) {
    if (content[field] && !(/^(https?:\/\/)/i.test(content[field]) || /^\/(?!\/)/.test(content[field]))) {
      return { error: `${field === 'imageUrl' ? 'Image' : 'Link'} must be an http(s) URL or a site-relative path.` };
    }
  }
  const order = body.order === undefined ? 0 : Number(body.order);
  if (!Number.isInteger(order) || order < 0 || order > 10000) return { error: 'Order must be a whole number from 0 to 10,000.' };
  const active = body.active === undefined ? true : body.active;
  if (typeof active !== 'boolean') return { error: 'Choose whether this content is published.' };
  return {
    value: {
      section: body.section,
      title,
      ...content,
      order,
      active,
    },
  };
}

export async function listWebsiteContent(req, res, next) {
  try {
    const filter = {};
    if (CONTENT_SECTIONS.has(req.query.section)) filter.section = req.query.section;
    if (req.query.public === 'true') filter.active = true;
    const items = await WebsiteContent.find(filter).sort({ section: 1, order: 1, createdAt: -1 }).lean();
    return res.json({ items: items.map(publicContent) });
  } catch (error) {
    return next(error);
  }
}

export async function listPublicWebsiteContent(req, res, next) {
  try {
    const filter = { active: true };
    if (CONTENT_SECTIONS.has(req.query.section)) filter.section = req.query.section;
    const items = await WebsiteContent.find(filter).sort({ section: 1, order: 1, createdAt: -1 }).lean();
    return res.json({ items: items.map(publicContent) });
  } catch (error) {
    return next(error);
  }
}

export async function createWebsiteContent(req, res, next) {
  try {
    const { value, error } = normalizeContentInput(req.body || {});
    if (error) return res.status(400).json({ message: error });
    const item = await WebsiteContent.create(value);
    return res.status(201).json({ item: publicContent(item) });
  } catch (error) {
    return next(error);
  }
}

export async function updateWebsiteContent(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Choose valid website content.' });
    const { value, error } = normalizeContentInput(req.body || {});
    if (error) return res.status(400).json({ message: error });
    const item = await WebsiteContent.findByIdAndUpdate(req.params.id, value, { new: true, runValidators: true });
    if (!item) return res.status(404).json({ message: 'Website content not found.' });
    return res.json({ item: publicContent(item) });
  } catch (error) {
    return next(error);
  }
}

export async function deleteWebsiteContent(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Choose valid website content.' });
    const item = await WebsiteContent.findByIdAndDelete(req.params.id);
    if (!item) return res.status(404).json({ message: 'Website content not found.' });
    return res.json({ message: 'Website content deleted.' });
  } catch (error) {
    return next(error);
  }
}
