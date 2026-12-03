module.exports = {
    tableName: 'pertandingan',

    attributes: {
        kelas_turnamen_id: {
            model: 'KelasTurnamen',
            required: true,
        },

        lapangan_id: {
            model: 'Lapangan',
            columnName: 'lapangan_id',
        },

        peserta1_pendaftaran_id: {
            model: 'Pendaftaran',
        },

        peserta2_pendaftaran_id: {
            model: 'Pendaftaran',
        },

        pemenang_pendaftaran_id: {
            model: 'Pendaftaran',
        },

        next_match_id: {
            model: 'Pertandingan',
        },

        babak: {
            type: 'string',
            required: true,
        },

        nomor_pertandingan: {
            type: 'number',
            required: true,
        },

        tanggal_pertandingan: {
            type: 'ref',
            columnType: 'date',
        },

        waktu_pertandingan: {
            type: 'ref',
            columnType: 'time',
        },

        status_pertandingan: {
            type: 'string',
            isIn: [
                'belum_dimulai',
                'berlangsung',
                'selesai',
                'ditunda',
                'dibatalkan',
            ],
            defaultsTo: 'belum_dimulai',
        },

        status_publikasi: {
            type: 'string',
            isIn: ['draft', 'published'],
            defaultsTo: 'draft',
        },

        game_pertandingan: {
            collection: 'GamePertandingan',
            via: 'pertandingan_id',
        },

        penugasan_wasit: {
            collection: 'PenugasanWasit',
            via: 'pertandingan_id',
        },

        riwayat_pelanggaran: {
            type: 'json',
            defaultsTo: [],
        },
    },
};