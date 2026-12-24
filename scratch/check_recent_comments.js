const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (!supabaseUrl || !supabaseKey) {
    console.error('Faltan NEXT_PUBLIC_SUPABASE_URL o NEXT_PUBLIC_SUPABASE_ANON_KEY');
    process.exit(1);
}
const supabase = createClient(supabaseUrl, supabaseKey);

async function checkComments() {
    const { data, error } = await supabase
        .from('Comentarios')
        .select('*')
        .order('id', { ascending: false })
        .limit(5);

    console.log("Comentarios sample:", JSON.stringify(data, null, 2));

    // Also check what other services have
    const { data: services } = await supabase
        .from('Servicios')
        .select('id, consecutivo, comercial_id, created_at')
        .order('id', { ascending: false })
        .limit(10);
        
    console.log("Services sample:", services);
}

checkComments();
