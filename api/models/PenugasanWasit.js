module.exports = {
    tableName: 'penugasan_wasit',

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

        wasit_id: {
            model: 'User',
            required: true,
            columnName: 'wasit_id',
        },

        peran: {
            type: 'string',
            required: true,
            isIn: [
                'wasit_utama',
                'service_judge',
                'hakim_garis',
            ],
            columnName: 'peran',
        },
    },
};