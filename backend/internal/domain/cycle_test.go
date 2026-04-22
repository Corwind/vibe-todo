package domain

import "testing"

func TestHasCycle(t *testing.T) {
	cases := []struct {
		name  string
		graph map[string][]string
		want  bool
	}{
		{
			name:  "empty",
			graph: map[string][]string{},
			want:  false,
		},
		{
			name:  "single node no edges",
			graph: map[string][]string{"a": nil},
			want:  false,
		},
		{
			name:  "self loop",
			graph: map[string][]string{"a": {"a"}},
			want:  true,
		},
		{
			name: "linear chain",
			graph: map[string][]string{
				"a": {"b"},
				"b": {"c"},
				"c": nil,
			},
			want: false,
		},
		{
			name: "direct cycle",
			graph: map[string][]string{
				"a": {"b"},
				"b": {"a"},
			},
			want: true,
		},
		{
			name: "indirect cycle",
			graph: map[string][]string{
				"a": {"b"},
				"b": {"c"},
				"c": {"a"},
			},
			want: true,
		},
		{
			name: "diamond no cycle",
			graph: map[string][]string{
				"a": {"b", "c"},
				"b": {"d"},
				"c": {"d"},
				"d": nil,
			},
			want: false,
		},
		{
			name: "disconnected with one cyclic component",
			graph: map[string][]string{
				"a": {"b"},
				"b": nil,
				"x": {"y"},
				"y": {"x"},
			},
			want: true,
		},
		{
			name: "edges to unknown nodes are ignored",
			graph: map[string][]string{
				"a": {"ghost"},
			},
			want: false,
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := HasCycle(tc.graph); got != tc.want {
				t.Errorf("HasCycle = %v, want %v", got, tc.want)
			}
		})
	}
}
