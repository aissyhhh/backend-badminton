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

    update: async function (req, res) {
        try {
            const id = req.params.id;
            const { nama_lapangan, status } = req.body;

            const data = {};

            if (nama_lapangan !== undefined) {
                if (!nama_lapangan.trim()) {
                    return res.badRequest({
                        message: 'Nama lapangan tidak boleh kosong',
                    });
                }

                data.nama_lapangan = nama_lapangan.trim();
            }

            if (status !== undefined) {
                if (!['aktif', 'nonaktif'].includes(status)) {
                    return res.badRequest({
                        message: 'Status lapangan tidak valid',
                    });
                }

                data.status = status;
            }

            const lapangan = await Lapangan.updateOne({ id }).set(data);

            if (!lapangan) {
                return res.notFound({
                    message: 'Lapangan tidak ditemukan',
                });
            }

            return res.json({
                message: 'Lapangan berhasil diperbarui',
                data: lapangan,
            });
        } catch (error) {
            sails.log.error(error);
            return res.serverError({
                message: 'Gagal memperbarui lapangan',
                error: error.message,
            });
        }
    },

    destroy: async function (req, res) {
        try {
            const id = req.params.id;

            const lapangan = await Lapangan.findOne({ id });

            if (!lapangan) {
                return res.notFound({
                    message: 'Lapangan tidak ditemukan',
                });
            }

            const pertandingan = await Pertandingan.findOne({
                lapangan_id: id,
            });

            if (pertandingan) {
                return res.badRequest({
                    message: 'Lapangan tidak bisa dihapus karena sudah digunakan dalam pertandingan',
                });
            }

            await Lapangan.destroyOne({ id });

            return res.json({
                message: 'Lapangan berhasil dihapus',
            });
        } catch (error) {
            sails.log.error(error);
            return res.serverError({
                message: 'Gagal menghapus lapangan',
                error: error.message,
            });
        }
    },
};