import IndustryProblem from '../models/IndustryProblem.js';

export async function createIndustryProblem(req, res, next) {
  try {
<<<<<<< HEAD
    const { title, dept, level, source } = req.body || {};
=======
    if (req.auth.role !== 'coordinator') {
      return res.status(403).json({ message: 'Only program coordinators can add industry problems.' });
    }
    const { title, dept, level, source } = req.body;
>>>>>>> origin/main
    const fields = { title, dept, level, source };
    if (Object.values(fields).some((value) => typeof value !== 'string' || !value.trim())) {
      return res.status(400).json({ message: 'Title, department, level and source are required.' });
    }

    const problem = await IndustryProblem.create({
      title: title.trim(),
      dept: dept.trim(),
      level: level.trim(),
      source: source.trim(),
    });
    return res.status(201).json({
      problem: {
        id: problem.id,
        title: problem.title,
        dept: problem.dept,
        level: problem.level,
        source: problem.source,
      },
    });
  } catch (error) {
    return next(error);
  }
}
