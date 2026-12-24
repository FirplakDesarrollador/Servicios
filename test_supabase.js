const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (!supabaseUrl || !supabaseKey) {
    console.error('Faltan NEXT_PUBLIC_SUPABASE_URL o NEXT_PUBLIC_SUPABASE_ANON_KEY');
    process.exit(1);
}
const supabase = createClient(
    supabaseUrl,
    supabaseKey
);

async function test() {
    const { count: countAbiertos } = await supabase
        .from('query_servicios')
        .select('*', { count: 'exact', head: true })
        .eq('estado', true);
        
    const { count: countTodos } = await supabase
        .from('query_servicios')
        .select('*', { count: 'exact', head: true });

    console.log('Total abiertos:', countAbiertos);
    console.log('Total general:', countTodos);
}

test();
