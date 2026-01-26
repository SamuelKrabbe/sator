<script lang="ts">
    import AppBar from "./components/AppBar.svelte";
    let principal = 0;
    let juros = 0;
    $: total = principal + principal * (juros / 100);
</script>

<AppBar />
<main>
    <h1>Calculadora SPV</h1>

    <label>
        Principal:
        <input type="number" bind:value={principal} />
    </label>

    <label>
        Juros (%):
        <input type="number" bind:value={juros} />
    </label>

    <p>
        Principal: {principal}
        <br />
        Juros: {juros}%
    </p>

    <p>Total: {total}</p>
</main>
