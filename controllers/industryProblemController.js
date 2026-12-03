import mongoose from 'mongoose';
import IndustryProblem from '../models/IndustryProblem.js';

const PROBLEM_FIELDS = ['title', 'level', 'source'];
const ALLOWED_TRANSITIONS = {
  pending: ['open', 'archived'],
  open: ['closed', 'archived'],
  closed: ['open', 'archived'],
  archived: [],
};

function publicProblem(problem, userId) {
  return {
    id: problem._id.toString(),
    title: problem.title,
    dept: problem.dept,
    level: problem.level,
    source: problem.source,
    status: problem.status,
    createdAt: problem.createdAt,
    reviewedAt: problem.reviewedAt,
    manageable: problem.createdBy?.toString() === userId,
  };
}

function validProblemDetails(details) {
  const limits = { title: 180, level: 40, source: 80 };
  return PROBLEM_FIELDS.every((field) =>
    typeof details[field] === 'string'
    && details[field].trim().length > 0
    && details[field].trim().length <= limits[field]
  );
}

export async function createIndustryProblem(req, res, next) {
  try {
    const details = req.body || {};
    if (!validProblemDetails(details)) {
      return res.status(400).json({ message: 'Enter a title, level and source within the allowed lengths.' });
    }
    if (typeof details.dept !== 'string' || details.dept.trim() !== req.auth.assignedDepartment) {
      return res.status(403).json({ message: 'Coordinators can only add problems for their assigned department.' });
    }

    const problem = await IndustryProblem.create({
      title: details.title.trim(),
      dept: req.auth.assignedDepartment,
      level: details.level.trim(),
      source: details.source.trim(),
      status: 'pending',
      createdBy: req.auth.userId,
    });
    return res.status(201).json({ problem: publicProblem(problem, req.auth.userId) });
  } catch (error) {
    return next(error);
  }
}

export async function updateIndustryProblem(req, res, next) {
  try {
    const { problemId } = req.params;
    if (!mongoose.isValidObjectId(problemId)) {
      return res.status(400).json({ message: 'Choose a valid industry problem.' });
    }

    const details = req.body || {};
    if (!validProblemDetails(details)) {
      return res.status(400).json({ message: 'Enter a title, level and source within the allowed lengths.' });
    }

    const problem = await IndustryProblem.findOne({
      _id: problemId,
      dept: req.auth.assignedDepartment,
      createdBy: req.auth.userId,
    });
    if (!problem) return res.status(404).json({ message: 'Industry problem not found among your submissions.' });
    if (problem.status === 'archived') {
      return res.status(409).json({ message: 'Archived industry problems cannot be edited.' });
    }

    problem.title = details.title.trim();
    problem.level = details.level.trim();
    problem.source = details.source.trim();
    await problem.save();
    return res.json({ problem: publicProblem(problem, req.auth.userId) });
  } catch (error) {
    return next(error);
  }
}

export async function setIndustryProblemStatus(req, res, next) {
  try {
    const { problemId } = req.params;
    const { status } = req.body || {};
    if (!mongoose.isValidObjectId(problemId)) {
      return res.status(400).json({ message: 'Choose a valid industry problem.' });
    }
    if (!Object.hasOwn(ALLOWED_TRANSITIONS, status)) {
      return res.status(400).json({ message: 'Choose a valid problem workflow status.' });
    }

    const problem = await IndustryProblem.findOne({
      _id: problemId,
      dept: req.auth.assignedDepartment,
      createdBy: req.auth.userId,
    });
    if (!problem) return res.status(404).json({ message: 'Industry problem not found among your submissions.' });
    if (problem.status === status) return res.json({ problem: publicProblem(problem, req.auth.userId) });
    if (!ALLOWED_TRANSITIONS[problem.status]?.includes(status)) {
      return res.status(409).json({ message: `A problem cannot move from ${problem.status} to ${status}.` });
    }

    if (status === 'open') {
      problem.reviewedBy = req.auth.userId;
      problem.reviewedAt = new Date();
    }
    problem.status = status;
    await problem.save();
    return res.json({ problem: publicProblem(problem, req.auth.userId) });
  } catch (error) {
    return next(error);
  }
}
