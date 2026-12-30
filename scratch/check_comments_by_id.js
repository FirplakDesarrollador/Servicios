const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (!supabaseUrl || !supabaseKey) {
    console.error('Faltan NEXT_PUBLIC_SUPABASE_URL o NEXT_PUBLIC_SUPABASE_ANON_KEY');
    process.exit(1);
}
const supabase = createClient(supabaseUrl, supabaseKey);

async function findComments() {
    // Check various services
    const testIds = [11402, 11401, 11400, 11399, 11343, 11335];
    for (const id of testIds) {
        const { data: c } = await supabase.from('Comentarios').select('*').eq('servicio_id', id);
        console.log(`Comentarios for servicio_id ${id}:`, c);
    }
}

findComments();
