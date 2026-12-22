const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (!supabaseUrl || !supabaseKey) {
    console.error('Faltan NEXT_PUBLIC_SUPABASE_URL o NEXT_PUBLIC_SUPABASE_ANON_KEY');
    process.exit(1);
}
const supabase = createClient(supabaseUrl, supabaseKey);

async function run() {
    const { data, error } = await supabase
        .from('Servicios')
        .select('*')
        .in('consecutivo', ['FEdiPorMant93643', 'FEdiPorInst54568']);
        
    if (error) {
        console.error('Error fetching:', error);
    } else {
        console.log(JSON.stringify(data, null, 2));
    }
}

run();
