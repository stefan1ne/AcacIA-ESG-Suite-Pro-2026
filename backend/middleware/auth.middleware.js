const jwt = require("jsonwebtoken");
const User = require("../models/user.model");

// Protect routes
exports.protect = async (req, res, next) => {
  let token;

  const jwtSecret = process.env.JWT_SECRET;
  if (!jwtSecret) {
    console.warn(
      "ATTENZIONE: La variabile d'ambiente JWT_SECRET non è impostata. Si sta utilizzando una chiave segreta predefinita e non sicura, adatta solo per lo sviluppo."
    );
  }
  const secret = jwtSecret || "a_very_insecure_default_secret_for_dev_only";

  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith("Bearer")
  ) {
    try {
      // Get token from header
      token = req.headers.authorization.split(" ")[1];

      // Verify token
      const decoded = jwt.verify(token, secret);

      // Get user from the token
      req.user = await User.findById(decoded.id).select("-password");

      // Check if user still exists
      if (!req.user) {
        return res
          .status(401)
          .json({ message: "Not authorized, user not found" });
      }

      next();
    } catch (error) {
      console.error(error);
      res.status(401).json({ message: "Not authorized, token failed" });
    }
  }

  if (!token) {
    res.status(401).json({ message: "Not authorized, no token" });
  }
};

// Grant access to specific roles
exports.authorize = (...roles) => {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        message: `User role ${req.user.role} is not authorized to access this route`,
      });
    }
    next();
  };
};