module.exports = {
    tableName: 'game_pertandingan',

    attributes: {
        id: {
            type: 'number',
            autoIncrement: true,
            columnName: 'id',
        },

        pertandingan_id: {
            model: 'Pertandingan',
            required: true,
            columnName: 'pertandingan_id',
        },

        nomor_game: {
            type: 'number',
            required: true, 
            min: 1,
            max: 3,
            columnName: 'nomor_game',
        },

        skor_peserta1: {
            type: 'number',
            defaultsTo: 0,
            min: 0,
            columnName: 'skor_peserta1',
        },

        skor_peserta2: {
            type: 'number',
            defaultsTo: 0,
            min: 0,
            columnName: 'skor_peserta2',
        },
    },
};