module.exports = {
    find: async function (req, res) {
        try {
            const lapangan = await Lapangan.find()
                .populate('turnamen_id')
                .sort('id DESC');

            return res.json({
                message: 'Data lapangan berhasil diambil',
                data: lapangan,
            });

        } catch (error) {
            sails.log.error(error);

            return res.serverError({
                message: 'Gagal mengambil data lapangan',
                error: error.message,
            });
        }
    },

    create: async function (req, res) {
        try {
            const { turnamen_id, nama_lapangan, status } = req.body;

            if (!turnamen_id || !nama_lapangan) {
                return res.badRequest({
                    message: 'Turnamen dan nama lapangan wajib diisi',
                });
            }

            const lapangan = await Lapangan.create({
                turnamen_id,
                nama_lapangan,
                status: status || 'aktif',
            }).fetch();

            return res.status(201).json({
                message: 'Lapangan berhasil ditambahkan',
                data: lapangan,
            });

        } catch (error) {
            sails.log.error(error);

            return res.serverError({
                message: 'Gagal menambahkan lapangan',
                error: error.message,
            });
        }
    },
};