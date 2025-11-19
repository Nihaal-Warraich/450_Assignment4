import React, { Component } from "react";
import * as d3 from "d3";

class InteractiveStreamGraph extends Component {
    componentDidUpdate(){
        const chartData = this.props.csvData;
        console.log("Rendering chart with data:", chartData);

        if (!chartData || chartData.length === 0) return;

        const llmModels = ["GPT-4", "Gemini", "PaLM-2", "Claude", "LLaMA-3.1"];

        const colors = {
            "GPT-4": "#e41a1c",
            "Gemini": "#377eb8",
            "PaLM-2": "#4daf4a",
            "Claude": "#984ea3",
            "LLaMA-3.1": "#ff7f00"
        };
        const colorScale = d3.scaleOrdinal().domain(llmModels).range(llmModels.map(m => colors[m]));

        //parsing data cuz i had issues with the dates
        const parsedData = chartData.map(d => {
            const base = { date: new Date(d.Date) };
            llmModels.forEach(m => {
                base[m] = d[m] !== undefined && d[m] !== null && d[m] !== "" ? +d[m] : 0;
            });
            return base;
        }).filter(d => d.date && !isNaN(d.date));

        // dimensions dividing by 1.5 so it fits better 
        const width = 600/1.5;
        const height = 500/1.5;


        const xScale = d3.scaleTime().domain(d3.extent(parsedData, d => d.date)).range([0, width]);

        const stack = d3.stack().keys(llmModels).offset(d3.stackOffsetWiggle);
        const stackedSeries = stack(parsedData);

        const yMin = d3.min(stackedSeries, layer => d3.min(layer, d => d[0]));
        const yMax = d3.max(stackedSeries, layer => d3.max(layer, d => d[1]));

        const yScale = d3.scaleLinear().domain([yMin, yMax]).range([height - 25, 0]);

        const areaGenerator = d3.area().x(d => xScale(d.data.date) + 10).y0(d => yScale(d[0])).y1(d => yScale(d[1])).curve(d3.curveCardinal);

        d3.select(".svg_parent").selectAll("*").remove();

        d3.select(".svg_parent").selectAll("path").data(stackedSeries).enter()
            .append("path").attr("d", areaGenerator)
            .attr("fill", d => colorScale(d.key)).attr("opacity", 0.95);

        // tooltip stuff 
        let tooltip = d3.select("body").select(".stream-tooltip");
        if (tooltip.empty()) {
            tooltip = d3.select("body").append("div")
                .attr("class", "stream-tooltip")
                .style("position", "absolute")
                .style("pointer-events", "none")
                .style("background", "white")
                .style("border", "1px solid #ccc")
                .style("padding", "8px")
                .style("box-shadow", "0 2px 6px rgba(0,0,0,0.15)")
                .style("display", "none");
        }

        //mini bar chart inside the tooltip 
        function renderMiniBar(modelKey, dataForModel, color) {
            tooltip.html("");
            const tooltipWidth = 240;
            const tooltipHeight = 140;

            const tMargin = { top: 10, right: 8, bottom: 28, left: 48 };

            const tW = tooltipWidth - tMargin.left - tMargin.right;
            const tH = tooltipHeight - tMargin.top - tMargin.bottom;

            tooltip.append("div").style("font-size", "10px").style("font-weight", "600").text(modelKey);

            const tsvg = tooltip.append("svg")
                .attr("width", tooltipWidth)
                .attr("height", tooltipHeight);

            const tg = tsvg.append("g").attr("transform", `translate(${tMargin.left},${tMargin.top})`);

            const x = d3.scaleTime().domain(d3.extent(dataForModel, d => d.date)).range([15, tW]);
            const y = d3.scaleLinear().domain([0, d3.max(dataForModel, d => d.value) || 1]).range([tH, 0]);

            const barWidth = Math.max(4, tW / Math.max(1, dataForModel.length) - 4);

            tg.selectAll("rect")
                .data(dataForModel)
                .enter().append("rect")
                .attr("x", d => x(d.date) - barWidth / 2)
                .attr("y", d => y(d.value))
                .attr("width", barWidth)
                .attr("height", d => Math.max(1, tH - y(d.value)))
                .attr("fill", color);

            const xAxis = d3.axisBottom(x).ticks(d3.timeMonth.every(1)).tickFormat(d3.timeFormat("%b"))

            const yAxis = d3.axisLeft(y).ticks(3).tickSizeOuter(0);

            tg.append("g").attr("transform", `translate(0, ${tH})`).call(xAxis).selectAll("text").style("font-size", "8px");

            tg.append("g").call(yAxis).selectAll("text").style("font-size", "8px");
        }

        d3.select(".svg_parent").selectAll("path")
            .on("mouseover", function(event, d) {
                const model = d.key;
                const modelSeries = parsedData.map(r => ({
                    date: r.date,
                    value: +r[model] || 0
                }));
                renderMiniBar(model, modelSeries, colorScale(model));
                tooltip.style("display", "block").style("opacity", 0.98);
                tooltip.style("left", (event.pageX + 12) + "px")
                       .style("top", (event.pageY + 12) + "px");
            })
            .on("mousemove", function(event) {
                tooltip.style("left", (event.pageX + 12) + "px")
                       .style("top", (event.pageY + 12) + "px");
            })
            .on("mouseout", function() {
                tooltip.style("display", "none");
                tooltip.html("");
            });

        const xAxis = d3.axisBottom(xScale).ticks(d3.timeMonth.every(1)).tickFormat(d3.timeFormat("%b"));

        d3.select(".svg_parent").append("g").attr("transform", `translate(${10}, ${height - 25 + 5})`).call(xAxis)
            .selectAll("text").style("font-size", "10px");

        const legendGroup = d3.select(".svg_parent").append("g").attr("transform", "translate(450, 20)");

        legendGroup.selectAll("rect").data(llmModels).enter().append("rect").attr("y", (d, i) => i * 25)
            .attr("width", 20).attr("height", 20)
            .attr("fill", d => colorScale(d)).attr("stroke", "grey");

        legendGroup.selectAll("text").data(llmModels).enter().append("text")
            .attr("x", 45).attr("y", (d, i) => 10 + i * 25)
            .text(d => d).style("font-size", "12px");
    }

    render() {
        return (
            //
            <svg style={{ width: 600, height: 500, marginTop: 100 }} className="svg_parent"></svg>
        );
    }
}

export default InteractiveStreamGraph;
