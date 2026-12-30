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
        .update({ coordinador_id: 59 })
        .eq('consecutivo', 'FEdiPorInst84152')
        .select();
        
    if (error) {
        console.error('Error updating:', error);
    } else {
        console.log('Updated service:', data);
    }
}

run();
