module.exports = async function (req, res, next) {
    try {
        const user = req.me;

        if (!user) {
            return res.forbidden('User belum login');
        }

        // Admin boleh update
        if (user.role === 'admin') {
            return next();
        }

        // Hanya wasit yang boleh melanjutkan
        if (user.role !== 'wasit') {
            return res.forbidden('Akses ditolak');
        }

        // Cek apakah wasit merupakan wasit utama
        const penugasan = await PenugasanWasit.findOne({
            pertandingan_id: req.param('id'),
            wasit_id: user.id,
            peran: 'wasit_utama',
        });

        if (!penugasan) {
            return res.forbidden(
                'Kamu bukan wasit utama pertandingan ini'
            );
        }

        return next();
    } catch (error) {
        sails.log.error(error);

        return res.serverError({
            message: 'Gagal memeriksa hak akses',
        });
    }
};