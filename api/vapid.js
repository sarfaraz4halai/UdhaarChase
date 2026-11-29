// Gives the app the public push key (safe to share). Empty if push is not set up yet.
module.exports = (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({ key: process.env.VAPID_PUBLIC_KEY || '' });
};
