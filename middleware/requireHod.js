export default function requireHod(req, res, next) {
  if (req.auth?.isHod !== true) {
    return res.status(403).json({ message: 'Only the department HoD can submit a mentor recommendation.' });
  }
  return next();
}
