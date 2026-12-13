module.exports = {
    tableName: 'draw',

    attributes: {
        kelas_turnamen_id: {
            model: 'KelasTurnamen',
            required: true,
        },

        peserta: {
            type: 'json',
            required: true,
        },

        status: {
            type: 'string',
            isIn: ['draft', 'published'],
            defaultsTo: 'draft',
        },
    },
};