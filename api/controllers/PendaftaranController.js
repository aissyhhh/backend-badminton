const path = require('path');
const fs = require('fs');

module.exports = {
    create: async function (req, res) {
        try {
            const { kelas_turnamen_id, peserta } = req.body;

            if (!kelas_turnamen_id) {
                return res.badRequest({ message: 'kelas_turnamen_id wajib diisi.' });
            }

            if (!peserta || !Array.isArray(peserta) || peserta.length === 0) {
                return res.badRequest({ message: 'Minimal 1 peserta harus diisi.' });
            }

            const kelasTurnamen = await KelasTurnamen.findOne({ id: kelas_turnamen_id })
                .populate('turnamen_id');

            if (!kelasTurnamen) {
                return res.notFound({ message: 'Kelas turnamen tidak ditemukan.' });
            }

            const turnamen = kelasTurnamen.turnamen_id;
            if (turnamen) {
                const today = new Date();
                const startRegist = new Date(turnamen.start_regist);
                const endRegist = new Date(turnamen.end_regist);

                if (today < startRegist || today > endRegist) {
                    return res.badRequest({
                        message: 'Pendaftaran belum dibuka atau sudah ditutup.',
                    });
                }

                if (!['akan_datang', 'pendaftaran', 'berlangsung'].includes(turnamen.status)) {
                    return res.badRequest({
                        message: 'Pendaftaran tidak tersedia untuk turnamen ini.',
                    });
                }
            }

            const kodePendaftaran = await sails.helpers.generateKodePendaftaran();

            const pendaftaran = await Pendaftaran.create({
                turnamen_id: kelasTurnamen.turnamen_id.id,
                kelas_turnamen_id: kelas_turnamen_id,
                kode_pendaftaran: kodePendaftaran,
                tanggal_daftar: new Date(),
                total_biaya: kelasTurnamen.harga,
                status_pendaftaran: 'pending',
            }).fetch();

            const pesertaRecords = [];

            for (let i = 0; i < peserta.length; i++) {
                const p = peserta[i];

                const record = await PesertaPendaftaran.create({
                    pendaftaran_id: pendaftaran.id,
                    player_id: null,
                    urutan_pemain: p.urutan_pemain || (i + 1),
                    kelas_turnamen_id: kelas_turnamen_id,
                    nama_lengkap: p.nama_lengkap,
                    nama_panggilan: p.nama_panggilan || null,
                    jenis_kelamin: p.jenis_kelamin || null,
                    tempat_lahir: p.tempat_lahir || null,
                    tanggal_lahir: p.tanggal_lahir || null,
                    nik: p.nik || null,
                    alamat: p.alamat || null,
                    nomor_tlp: p.nomor_tlp || null,
                    email: p.email || null,
                    pendidikan_terakhir: p.pendidikan_terakhir || null,
                    nama_klub: p.nama_klub || '',
                    nama_pelatih: p.nama_pelatih || '',
                    nama_ayah: p.nama_ayah || null,
                    pekerjaan_ayah: p.pekerjaan_ayah || null,
                    nomor_tlp_ayah: p.nomor_tlp_ayah || null,
                    nama_ibu: p.nama_ibu || null,
                    pekerjaan_ibu: p.pekerjaan_ibu || null,
                    nomor_tlp_ibu: p.nomor_tlp_ibu || null,
                    riwayat_pertandingan: p.riwayat_pertandingan || '',
                    pencapaian_tertinggi: p.pencapaian_tertinggi || '',
                    foto_akte: p.foto_akte || null,
                    foto_kk: p.foto_kk || null,
                    foto_peserta: p.foto_peserta || null,
                }).fetch();

                pesertaRecords.push(record);
            }

            return res.status(201).json({
                message: 'Pendaftaran berhasil dibuat.',
                data: {
                    pendaftaran: pendaftaran,
                    peserta: pesertaRecords,
                },
            });

        } catch (err) {
            sails.log.error('Error saat membuat pendaftaran:', err);
            sails.log.error('Detail:', err.raw || err.details || err.message);

            return res.serverError({
                message: 'Terjadi kesalahan server.',
                error: err.message,
                details: err.details || null,
            });
        }
    },

    find: async function (req, res) {
        try {
            const {
                kelas_turnamen_id,
                status_pendaftaran,
                kode_pendaftaran,
                page = 1,
                limit = 10,
            } = req.query;

            const turnamen_id = req.params.turnamenId || req.query.turnamen_id;

            const where = {};

            if (turnamen_id) {
                where.turnamen_id = parseInt(turnamen_id, 10);
            }

            if (kelas_turnamen_id) {
                where.kelas_turnamen_id = parseInt(kelas_turnamen_id);
            }
            if (status_pendaftaran) {
                where.status_pendaftaran = status_pendaftaran;
            }
            if (kode_pendaftaran) {
                where.kode_pendaftaran = { contains: kode_pendaftaran };
            }

            const skip = (parseInt(page) - 1) * parseInt(limit);

            const [data, total] = await Promise.all([
                Pendaftaran.find({ where })
                    .populate('kelas_turnamen_id')
                    .populate('peserta_pendaftaran')
                    .populate('pembayaran')
                    .sort('tanggal_daftar DESC')
                    .skip(skip)
                    .limit(parseInt(limit)),
                Pendaftaran.count(where),
            ]);

            return res.json({
                message: 'Data pendaftaran berhasil diambil.',
                data,
                meta: {
                    total,
                    page: parseInt(page),
                    limit: parseInt(limit),
                    totalPages: Math.ceil(total / parseInt(limit)),
                },
            });

        } catch (err) {
            sails.log.error('Error saat mengambil data pendaftaran:', err);
            return res.serverError({ message: 'Terjadi kesalahan server.', error: err.message });
        }
    },

    findOne: async function (req, res) {
        try {
            const { id } = req.params;

            const pendaftaran = await Pendaftaran.findOne({ id })
                .populate('turnamen_id')
                .populate('kelas_turnamen_id')
                .populate('peserta_pendaftaran')
                .populate('pembayaran');

            if (!pendaftaran) {
                return res.notFound({
                    message: 'Pendaftaran tidak ditemukan.',
                });
            }

            return res.json({
                message: 'Detail pendaftaran berhasil diambil.',
                data: pendaftaran,
            });

        } catch (err) {
            sails.log.error('Error saat mengambil detail pendaftaran:', err);

            return res.serverError({
                message: 'Terjadi kesalahan server.',
                error: err.message,
            });
        }
    },

    findByKode: async function (req, res) {
        try {
            const { kode } = req.params;

            const pendaftaran = await Pendaftaran.findOne({ kode_pendaftaran: kode })
                .populate('kelas_turnamen_id')
                .populate('peserta_pendaftaran')
                .populate('pembayaran');

            if (!pendaftaran) {
                return res.notFound({ message: 'Pendaftaran dengan kode tersebut tidak ditemukan.' });
            }

            return res.json({
                message: 'Pendaftaran ditemukan.',
                data: pendaftaran,
            });

        } catch (err) {
            sails.log.error('Error saat mencari pendaftaran by kode:', err);
            return res.serverError({ message: 'Terjadi kesalahan server.', error: err.message });
        }
    },

    updateStatus: async function (req, res) {
        try {
            const { id } = req.params;
            const { status_pendaftaran } = req.body;

            if (!['pending', 'confirmed', 'rejected'].includes(status_pendaftaran)) {
                return res.badRequest({
                    message: 'Status pendaftaran tidak valid.',
                });
            }

            const pendaftaran = await Pendaftaran.findOne({ id });

            if (!pendaftaran) {
                return res.notFound({
                    message: 'Pendaftaran tidak ditemukan.',
                });
            }

            const updated = await Pendaftaran.updateOne({ id }).set({
                status_pendaftaran,
            });

            let sinkronisasi = null;

            if (status_pendaftaran === 'confirmed') {
                try {
                    sinkronisasi =
                        await sails.helpers.sinkronisasiPesertaPendaftaran(
                            Number(id),
                        );
                } catch (err) {
                    sails.log.error('Gagal sinkronisasi peserta:', err);

                    sinkronisasi = {
                        berhasil: false,
                        message: err.message,
                    };
                }
            }

            return res.json({
                message: `Status pendaftaran berhasil diubah menjadi ${status_pendaftaran}.`,
                data: updated,
                sinkronisasi,
            });
        } catch (err) {
            sails.log.error('Gagal memperbarui status pendaftaran:', err);

            return res.serverError({
                message: 'Gagal memperbarui status pendaftaran.',
                error: err.message,
            });
        }
    },


    findPlayersByTurnamen: async function (req, res) {
        try {
            const turnamenId = Number(req.params.turnamenId);

            if (!Number.isInteger(turnamenId) || turnamenId <= 0) {
                return res.badRequest({
                    message: 'ID turnamen tidak valid.',
                });
            }

            const pendaftaranList = await Pendaftaran.find({
                turnamen_id: turnamenId,
                status_pendaftaran: 'confirmed',
            }).populate('kelas_turnamen_id');

            const pesertaTurnamen = [];

            for (const pendaftaran of pendaftaranList) {
                const pembayaran = await Pembayaran.findOne({
                    pendaftaran_id: pendaftaran.id,
                    status_pembayaran: 'verified',
                });

                if (!pembayaran) continue;

                const pesertaList = await PesertaPendaftaran.find({
                    pendaftaran_id: pendaftaran.id,
                }).sort('urutan_pemain ASC');

                if (!pesertaList.length) continue;

                const kelasTurnamen = pendaftaran.kelas_turnamen_id;

                const peserta = [];

                for (const item of pesertaList) {
                    let player = null;

                    if (item.player_id) {
                        player = await Player.findOne({
                            id: item.player_id,
                        });
                    }

                    peserta.push({
                        id: item.id,
                        player_id: item.player_id,
                        nama: item.nama_lengkap,
                        nama_panggilan: item.nama_panggilan,
                        gambar_diri: item.foto_peserta || player?.gambar_diri || null,
                        rank: player?.rank ?? null,
                        point: player?.point ?? null,
                        urutan_pemain: item.urutan_pemain,
                    });
                }

                pesertaTurnamen.push({
                    id: pendaftaran.id,
                    pendaftaran_id: pendaftaran.id,
                    kode_pendaftaran: pendaftaran.kode_pendaftaran,
                    kelas_turnamen_id: kelasTurnamen?.id || null,
                    sektor: kelasTurnamen?.sektor || null,
                    kategori_usia: kelasTurnamen?.kategori_usia || null,
                    nama_tampil: peserta.map((p) => p.nama).join(' / '),
                    jumlah_pemain: peserta.length,
                    peserta,
                });
            }

            return res.json({
                message: 'Data peserta turnamen berhasil diambil.',
                data: pesertaTurnamen,
            });

        } catch (err) {
            sails.log.error('Gagal mengambil peserta turnamen:', err);

            return res.serverError({
                message: 'Terjadi kesalahan saat mengambil data peserta turnamen.',
                error: err.message,
            });
        }
    },

    destroy: async function (req, res) {
        try {
            const { id } = req.params;

            const pendaftaran = await Pendaftaran.findOne({ id });

            if (!pendaftaran) {
                return res.notFound({
                    message: 'Pendaftaran tidak ditemukan.',
                });
            }

            if (pendaftaran.status_pendaftaran !== 'rejected') {
                return res.badRequest({
                    message: 'Hanya pendaftaran yang ditolak yang bisa dihapus.',
                });
            }

            const pembayaran = await Pembayaran.findOne({
                pendaftaran_id: id,
            });

            if (!pembayaran || pembayaran.status_pembayaran !== 'rejected') {
                return res.badRequest({
                    message: 'Hanya pendaftaran dengan pembayaran ditolak yang bisa dihapus.',
                });
            }

            await PesertaPendaftaran.destroy({
                pendaftaran_id: id,
            });

            await Pembayaran.destroy({
                pendaftaran_id: id,
            });

            await Pendaftaran.destroyOne({ id });

            return res.json({
                message: 'Pendaftaran berhasil dihapus.',
            });

        } catch (err) {
            sails.log.error('Error saat menghapus pendaftaran:', err);

            return res.serverError({
                message: 'Terjadi kesalahan server.',
                error: err.message,
            });
        }
    },

    uploadDokumen: async function (req, res) {
        try {
            const { peserta_id, tipe } = req.body;
            const appSource = req.headers['x-app-source'];

            const validTipes = ['foto_akte', 'foto_kk', 'foto_peserta'];

            if (!peserta_id || !tipe || !validTipes.includes(tipe)) {
                return res.badRequest({
                    message: 'peserta_id dan tipe wajib diisi.',
                });
            }

            const folderApp = {
                'frontend-1': 'shuttler',
                'frontend-2': 'shuttlehub',
            }[appSource];

            if (!folderApp) {
                return res.badRequest({
                    message: 'Identitas frontend tidak valid.',
                });
            }

            const peserta = await PesertaPendaftaran.findOne({
                id: peserta_id,
            });

            if (!peserta) {
                return res.notFound({
                    message: 'Peserta tidak ditemukan.',
                });
            }

            const uploadDir = path.join(
                sails.config.appPath,
                'uploads',
                folderApp,
                'dokumen-peserta'
            );

            fs.mkdirSync(uploadDir, { recursive: true });

            req.file('file').upload(
                {
                    dirname: uploadDir,
                    maxBytes: 5 * 1024 * 1024,
                },
                async (err, uploadedFiles) => {
                    if (err) {
                        return res.serverError({
                            message: 'Gagal upload file.',
                            error: err.message,
                        });
                    }

                    if (!uploadedFiles || uploadedFiles.length === 0) {
                        return res.badRequest({
                            message: 'Tidak ada file yang diupload.',
                        });
                    }

                    const file = uploadedFiles[0];
                    const extension = path.extname(file.filename).toLowerCase();

                    const allowedExtensions = ['.pdf', '.jpg', '.jpeg', '.png', '.webp',];

                    if (!allowedExtensions.includes(extension)) {
                        fs.unlink(file.fd, () => { });
                        return res.badRequest({
                            message: 'Format file harus JPG, JPEG, PNG, atau WEBP.',
                        });
                    }

                    const fileName = `${tipe}-${peserta_id}-${Date.now()}${extension}`;

                    const finalPath = path.join(uploadDir, fileName);

                    fs.renameSync(file.fd, finalPath);

                    const updateData = {};

                    if (tipe === 'foto_peserta') {
                        updateData[tipe] =
                            `/uploads/${folderApp}/foto-peserta/${fileName}`;
                    } else {
                        updateData[tipe] =
                            `/uploads/${folderApp}/dokumen-peserta/${fileName}`;
                    }

                    const updated = await PesertaPendaftaran.updateOne({
                        id: peserta_id,
                    }).set(updateData);

                    return res.json({
                        message: `${tipe} berhasil diupload.`,
                        data: updated,
                    });
                }
            );
        } catch (err) {
            sails.log.error('Error saat upload dokumen:', err);

            return res.serverError({
                message: 'Terjadi kesalahan server.',
                error: err.message,
            });
        }
    },


    serveDokumen: async function (req, res) {
        try {
            const { folderApp, filename } = req.params;

            console.log('FOLDER APP:', folderApp);
            console.log('FILENAME:', filename);

            const allowedApps = ['shuttlehub', 'shuttler'];

            if (!allowedApps.includes(folderApp)) {
                return res.badRequest({
                    message: 'Folder aplikasi tidak valid.',
                });
            }

            const safeFilename = path.basename(filename);

            const uploadDir = path.resolve(
                sails.config.appPath,
                'uploads',
                folderApp,
                'dokumen-peserta'
            );

            const filePath = path.resolve(uploadDir, safeFilename);

            console.log('PATH FILE:', filePath);
            console.log('FILE ADA:', fs.existsSync(filePath));

            if (!filePath.startsWith(uploadDir + path.sep)) {
                return res.badRequest({
                    message: 'Lokasi file tidak valid.',
                });
            }

            if (!fs.existsSync(filePath)) {
                return res.notFound({
                    message: 'Dokumen peserta tidak ditemukan.',
                });
            }

            return res.sendFile(filePath);
        } catch (err) {
            sails.log.error('Gagal menampilkan dokumen:', err);

            return res.serverError({
                message: 'Gagal menampilkan dokumen.',
            });
        }
    },

    serveFotoPeserta: async function (req, res) {
        try {
            const { folderApp, filename } = req.params;

            const allowedApps = ['shuttlehub', 'shuttler'];

            if (!allowedApps.includes(folderApp)) {
                return res.badRequest({
                    message: 'Folder aplikasi tidak valid.',
                });
            }

            const safeFilename = path.basename(filename);

            if (!safeFilename.startsWith('foto_peserta-')) {
                return res.forbidden({
                    message: 'File tidak diizinkan.',
                });
            }

            const uploadDir = path.resolve(
                sails.config.appPath,
                'uploads',
                folderApp,
                'dokumen-peserta'
            );

            const filePath = path.resolve(uploadDir, safeFilename);

            if (!filePath.startsWith(uploadDir + path.sep)) {
                return res.badRequest({
                    message: 'Lokasi file tidak valid.',
                });
            }

            if (!fs.existsSync(filePath)) {
                return res.notFound({
                    message: 'Foto peserta tidak ditemukan.',
                });
            }

            return res.sendFile(filePath);

        } catch (err) {
            sails.log.error('Gagal menampilkan foto peserta:', err);

            return res.serverError({
                message: 'Gagal menampilkan foto peserta.',
            });
        }
    },

};