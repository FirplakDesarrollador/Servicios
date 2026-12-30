const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (!supabaseUrl || !supabaseKey) {
    console.error('Faltan NEXT_PUBLIC_SUPABASE_URL o NEXT_PUBLIC_SUPABASE_ANON_KEY');
    process.exit(1);
}
const supabase = createClient(supabaseUrl, supabaseKey);

async function run() {
    const { data: user, error } = await supabase
        .from('Usuarios')
        .select('*')
        .ilike('correo', '%edison.porras%');
        
    console.log("Usuario:", JSON.stringify(user, null, 2));
}

run();
