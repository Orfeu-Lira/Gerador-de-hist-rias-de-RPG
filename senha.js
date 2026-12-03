// bcrypt utiliza somente os primeiros 72 bytes UTF-8.
module.exports = s => typeof s === 'string' && s.length >= 8 && s.length <= 72 && Buffer.byteLength(s, 'utf8') <= 72;
