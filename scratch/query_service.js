const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (!supabaseUrl || !supabaseKey) {
    console.error('Faltan NEXT_PUBLIC_SUPABASE_URL o NEXT_PUBLIC_SUPABASE_ANON_KEY');
    process.exit(1);
}
const supabase = createClient(supabaseUrl, supabaseKey);

async function run() {
    // let's try to query without single to avoid 406 or similar errors causing null
    const { data: ubi, error } = await supabase
        .from('Ubicaciones')
        .select('*')
        .eq('id', 3119);
        
    console.log('Ubicacion array:', ubi);
    
    // Also, query what emails are on this service. Maybe Power Automate looks at a different view, like 'vista_power_automate'?
    const { data: vw } = await supabase.from('vista_servicios_detallados').select('*').limit(1).catch(()=>({data:null}));
    console.log('View existence check:', vw ? 'exists' : 'no');
}

run();
