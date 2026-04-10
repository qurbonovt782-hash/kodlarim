const axios = require('axios');
const key = 'y3IHT34r2QbLkBOldIZbhJRItb'; // From settings
const url = 'https://neosmm.uz/api/v2';

(async () => {
    try {
        const res = await axios.post(url, { action: 'services', key });
        const categories = [...new Set(res.data.map(s => s.category).filter(Boolean))];
        console.log("Found Categories: ");
        categories.forEach(c => console.log(c));
    } catch(e) {
        console.error(e.message);
    }
})();
