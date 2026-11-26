module.exports = {
    findByKelas: async function (req, res) {
        try {
            const kelasId = req.param('kelasId');

            const draw = await Draw.findOne({
                kelas_turnamen_id: kelasId,
            });

            if (!draw) {
                return res.status(404).json({
                    message: 'Draw belum tersedia',
                });
            }

            return res.json({
                message: 'Draw berhasil diambil',
                data: draw,
            });

        } catch (error) {
            sails.log.error(error);

            return res.serverError({
                message: 'Gagal mengambil data draw',
            });
        }
    },

    save: async function (req, res) {
        try {
            const { kelas_turnamen_id, peserta } = req.body;

            if (!kelas_turnamen_id || !Array.isArray(peserta) || peserta.length < 2) {
                return res.badRequest({
                    message: 'Kelas turnamen dan minimal 2 peserta wajib diisi',
                });
            }

            const kelas = await KelasTurnamen.findOne({
                id: kelas_turnamen_id,
            });

            if (!kelas) {
                return res.notFound({
                    message: 'Kelas turnamen tidak ditemukan',
                });
            }

            const drawLama = await Draw.findOne({
                kelas_turnamen_id,
            });

            if (drawLama) {
                if (drawLama.status === 'published') {
                    return res.badRequest({
                        message: 'Draw sudah dipublikasikan dan tidak dapat diacak ulang',
                    });
                }

                const draw = await Draw.updateOne({
                    id: drawLama.id,
                }).set({
                    peserta,
                    status: 'draft',
                });

                return res.json({
                    message: 'Draw berhasil diperbarui',
                    data: draw,
                });
            }

            const draw = await Draw.create({
                kelas_turnamen_id,
                peserta,
                status: 'draft',
            }).fetch();

            return res.status(201).json({
                message: 'Draw berhasil disimpan',
                data: draw,
            });

        } catch (error) {
            sails.log.error(error);

            return res.serverError({
                message: 'Gagal menyimpan draw',
                error: error.message,
            });
        }
    },

    updateStatus: async function (req, res) {
        try {
            const id = req.param('id');
            const { status } = req.body;

            if (!['draft', 'published'].includes(status)) {
                return res.badRequest({
                    message: 'Status draw tidak valid',
                });
            }

            const draw = await Draw.updateOne({ id }).set({
                status,
            });

            if (!draw) {
                return res.notFound({
                    message: 'Draw tidak ditemukan',
                });
            }

            return res.json({
                message: 'Status draw berhasil diperbarui',
                data: draw,
            });

        } catch (error) {
            sails.log.error(error);

            return res.serverError({
                message: 'Gagal memperbarui status draw',
            });
        }
    },
};